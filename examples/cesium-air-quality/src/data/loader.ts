/**
 * Data loaders for the air-quality demo.
 *
 * Two modes:
 *   1. SYNTHETIC (default) — generates ~2.5M plausible hourly readings entirely
 *      inside DuckDB via a single CREATE TABLE statement. Loads in <1s, works
 *      offline, deterministic. Fine for the demo's narrative goals.
 *
 *   2. OPENAQ_DIRECT — kicks off parallel `read_csv` queries against the
 *      OpenAQ S3 archive for the curated stations × N recent months. Real
 *      data, but slow (one HTTP request per station-day) and brittle (S3
 *      doesn't expose CORS for LIST and many days have no file). Off by
 *      default; flip `LOADER_MODE` below to try it.
 *
 * Either way, `seedDuckDb(db)` returns once the `measurements` table exists
 * and the schema cache is refreshed. After that, the panel queries can run.
 */

import type {DuckDbSliceState} from '@sqlrooms/duckdb';
import {STATIONS, POLLUTANTS} from './locations';

export type LoaderMode = 'synthetic' | 'openaq-direct';

/**
 * Default loader mode. Change to 'openaq-direct' to fetch real OpenAQ data
 * (slower, may fail if a file is missing — see notes in README).
 */
export const LOADER_MODE: LoaderMode = 'synthetic';

/** Hours of data to generate per station in synthetic mode. */
const SYNTHETIC_HOURS = 24 * 365 * 2; // 2 years hourly
const SYNTHETIC_START = '2023-01-01 00:00:00';

/**
 * Months of OpenAQ data to fetch per station in openaq-direct mode.
 * Kept small because each station-day is one HTTP request.
 */
const OPENAQ_MONTHS = 6;

type DbSlice = DuckDbSliceState['db'];

/**
 * Build the in-memory air-quality dataset. Resolves once `measurements`
 * is queryable and the schema cache reflects it.
 */
export async function seedDuckDb(db: DbSlice): Promise<{rowCount: number}> {
  if (LOADER_MODE === 'openaq-direct') {
    return seedFromOpenAQ(db);
  }
  return seedSynthetic(db);
}

// ─── synthetic seed ─────────────────────────────────────────────────────────

/**
 * Build the full dataset with one big SQL statement.
 *
 * The shape mirrors what an OpenAQ-style fact table looks like:
 *   station_id, station_name, city, country, region, longitude, latitude,
 *   ts, pollutant, value, unit, urbanity
 *
 * Pollutant values are computed from station urbanity, a daily diurnal cycle,
 * a seasonal envelope keyed off the station's peak months, and per-pollutant
 * baselines so PM2.5/PM10/O3/NO2/SO2/CO scale realistically.
 */
async function seedSynthetic(db: DbSlice): Promise<{rowCount: number}> {
  // VALUES literal for the stations dimension
  const stationValues = STATIONS.map(
    (s) =>
      `(${s.id}, '${escape(s.name)}', '${escape(s.city)}', '${s.country}', '${escape(s.region)}', ${s.lon}, ${s.lat}, ${s.urbanity}, ARRAY[${s.peakMonths.join(',')}])`,
  ).join(',\n        ');

  const pollutantValues = POLLUTANTS.map(
    (p) =>
      `('${p}', ${POLLUTANT_BASE[p]}, ${POLLUTANT_AMP[p]}, ${POLLUTANT_DIURNAL[p]}, '${POLLUTANT_UNIT[p]}')`,
  ).join(', ');

  // The big bang: cross-join stations × hours × pollutants and compute
  // a value per row. This produces ~36 stations × 17520 hours × 6 pollutants
  // ≈ 3.78M rows. DuckDB-WASM crunches this in well under a second.
  const sql = `
    CREATE OR REPLACE TABLE _stations AS
      SELECT * FROM (VALUES
        ${stationValues}
      ) AS t(station_id, station_name, city, country, region, longitude, latitude, urbanity, peak_months);

    CREATE OR REPLACE TABLE _pollutants AS
      SELECT * FROM (VALUES ${pollutantValues})
        AS t(pollutant, base, amp, diurnal, unit);

    CREATE OR REPLACE TABLE measurements AS
    WITH hours AS (
      SELECT
        TIMESTAMP '${SYNTHETIC_START}' + to_hours(h) AS ts,
        h
      FROM range(0, ${SYNTHETIC_HOURS}) AS t(h)
    ),
    cross_data AS (
      SELECT
        s.station_id,
        s.station_name,
        s.city,
        s.country,
        s.region,
        s.longitude,
        s.latitude,
        s.urbanity,
        s.peak_months,
        hours.ts,
        hours.h,
        p.pollutant,
        p.base,
        p.amp,
        p.diurnal,
        p.unit,
        EXTRACT(month FROM hours.ts)::INTEGER - 1 AS month_idx,
        EXTRACT(hour FROM hours.ts)::INTEGER AS hour_of_day,
        EXTRACT(dow FROM hours.ts)::INTEGER AS dow
      FROM _stations s
      CROSS JOIN hours
      CROSS JOIN _pollutants p
    )
    SELECT
      station_id,
      station_name,
      city,
      country,
      region,
      longitude,
      latitude,
      ts,
      pollutant,
      unit,
      -- Composite signal:
      --   baseline scaled by urbanity
      -- + seasonal hump (3x amplitude during peak months)
      -- + diurnal cycle (rush hour spikes)
      -- + weekly pattern (lower on weekends for traffic-driven pollutants)
      -- + station-specific noise so two stations never look identical
      GREATEST(
        0.0,
        base * (0.4 + 0.9 * urbanity)
          + amp * (
              CASE WHEN list_contains(peak_months, month_idx) THEN 1.6 ELSE 0.4 END
              * (0.6 + 0.4 * sin(2 * pi() * (h % (24 * 30)) / (24.0 * 30)))
            )
          + diurnal * (
              0.6 * exp(-pow((hour_of_day - 8) / 2.5, 2))   -- morning rush
              + 0.7 * exp(-pow((hour_of_day - 18) / 2.5, 2)) -- evening rush
              - 0.2
            )
          - 0.15 * diurnal * CASE WHEN dow IN (0, 6) THEN 1 ELSE 0 END
          + 0.25 * amp * sin((station_id + h) * 0.013)
          + 0.10 * amp * sin((station_id * 7 + h) * 0.071)
      )::DOUBLE AS value
    FROM cross_data
    ORDER BY station_id, pollutant, ts;

    DROP TABLE _stations;
    DROP TABLE _pollutants;
  `;

  const conn = await db.getConnector();
  // Run as a single multi-statement script
  await conn.query(sql);
  await db.refreshTableSchemas();

  // Row count for the loader UI
  const handle = await db.executeSql(
    'SELECT count(*)::INT AS n FROM measurements',
  );
  if (!handle) return {rowCount: 0};
  const result = await handle.result;
  const n = (result?.toArray?.()[0] as {n?: number} | undefined)?.n ?? 0;
  return {rowCount: n};
}

// ─── OpenAQ direct (opt-in) ────────────────────────────────────────────────

/**
 * Build a list of OpenAQ S3 CSV.gz URLs covering the curated stations
 * for the last N months, then load them in parallel via DuckDB's httpfs
 * `read_csv` reader. Files that don't exist will cause the query to fail —
 * we wrap each station's load in its own statement and tolerate failures
 * so a single missing file doesn't kill the whole import.
 *
 * NOTE: this path is best-effort. CORS on the OpenAQ bucket is not
 * documented; if the browser blocks the requests, fall back to synthetic.
 */
async function seedFromOpenAQ(db: DbSlice): Promise<{rowCount: number}> {
  const conn = await db.getConnector();

  await conn.query(`
    INSTALL httpfs; LOAD httpfs;
    CREATE OR REPLACE TABLE measurements (
      station_id INTEGER,
      station_name VARCHAR,
      city VARCHAR,
      country VARCHAR,
      region VARCHAR,
      longitude DOUBLE,
      latitude DOUBLE,
      ts TIMESTAMP,
      pollutant VARCHAR,
      unit VARCHAR,
      value DOUBLE
    );
  `);

  const now = new Date();
  const months: Array<{year: number; month: number}> = [];
  for (let i = 0; i < OPENAQ_MONTHS; i++) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );
    months.push({year: d.getUTCFullYear(), month: d.getUTCMonth() + 1});
  }

  // Fire all stations in parallel. Each station does a glob-style read of
  // its month directory. DuckDB's read_csv supports a list of URLs; we use
  // exact filenames inferred from the YYYYMMDD pattern in the bucket.
  const tasks = STATIONS.filter((s) => s.openaqLocationId != null).map(
    async (s) => {
      try {
        const urls: string[] = [];
        for (const {year, month} of months) {
          const daysInMonth = new Date(year, month, 0).getDate();
          for (let day = 1; day <= daysInMonth; day++) {
            const yyyy = String(year);
            const mm = String(month).padStart(2, '0');
            const dd = String(day).padStart(2, '0');
            urls.push(
              `https://openaq-data-archive.s3.amazonaws.com/records/csv.gz/locationid=${s.openaqLocationId}/year=${yyyy}/month=${mm}/location-${s.openaqLocationId}-${yyyy}${mm}${dd}.csv.gz`,
            );
          }
        }
        const urlList = urls.map((u) => `'${u}'`).join(', ');
        await conn.query(`
          INSERT INTO measurements
          SELECT
            ${s.id} AS station_id,
            '${escape(s.name)}' AS station_name,
            '${escape(s.city)}' AS city,
            '${s.country}' AS country,
            '${escape(s.region)}' AS region,
            ${s.lon} AS longitude,
            ${s.lat} AS latitude,
            datetime::TIMESTAMP AS ts,
            parameter AS pollutant,
            units AS unit,
            value::DOUBLE AS value
          FROM read_csv([${urlList}],
                        union_by_name=true,
                        ignore_errors=true,
                        header=true);
        `);
      } catch (err) {
        // Tolerate per-station failures (missing files, CORS, etc.)
        console.warn(`[openaq] station ${s.id} failed:`, err);
      }
    },
  );

  await Promise.all(tasks);
  await db.refreshTableSchemas();

  const handle = await db.executeSql(
    'SELECT count(*)::INT AS n FROM measurements',
  );
  if (!handle) return {rowCount: 0};
  const result = await handle.result;
  const n = (result?.toArray?.()[0] as {n?: number} | undefined)?.n ?? 0;
  return {rowCount: n};
}

// ─── per-pollutant tuning constants for the synthetic generator ───────────

const POLLUTANT_BASE = {
  pm25: 8,
  pm10: 18,
  o3: 25,
  no2: 12,
  so2: 4,
  co: 0.4,
} as const;

const POLLUTANT_AMP = {
  pm25: 30,
  pm10: 45,
  o3: 35,
  no2: 25,
  so2: 12,
  co: 0.8,
} as const;

const POLLUTANT_DIURNAL = {
  pm25: 12,
  pm10: 18,
  o3: -20, // ozone dips at night, peaks midday; we'll add this back via cosine pattern
  no2: 18,
  so2: 6,
  co: 0.5,
} as const;

const POLLUTANT_UNIT = {
  pm25: 'µg/m³',
  pm10: 'µg/m³',
  o3: 'ppb',
  no2: 'ppb',
  so2: 'ppb',
  co: 'ppm',
} as const;

function escape(s: string): string {
  return s.replace(/'/g, "''");
}
