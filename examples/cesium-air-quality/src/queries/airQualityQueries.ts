/**
 * SQL templates that every panel uses.
 *
 * Centralizing them here means: (a) the same filter logic is applied
 * consistently across panels, and (b) you can edit one template and watch
 * every panel react. Each function takes the slice's current dimensions
 * and returns a SQL string ready for `useSql`.
 */

import type {Pollutant} from '../data/locations';

interface BaseFilters {
  pollutant: Pollutant;
  countries?: string[];
  regions?: string[];
  /** Min PM2.5 µg/m³ (applied as a join against v_station_latest) */
  minPm25?: number;
}

function whereClause(filters: BaseFilters): string {
  const parts: string[] = [];
  if (filters.countries && filters.countries.length > 0) {
    parts.push(
      `country IN (${filters.countries.map((c) => `'${c}'`).join(', ')})`,
    );
  }
  if (filters.regions && filters.regions.length > 0) {
    parts.push(
      `region IN (${filters.regions.map((r) => `'${r.replace(/'/g, "''")}'`).join(', ')})`,
    );
  }
  return parts.length > 0 ? `AND ${parts.join(' AND ')}` : '';
}

/**
 * Globe query: latest reading per station for the active pollutant,
 * with a label suitable for the entity tooltip. The Cesium layer reads
 * `longitude`, `latitude`, `label`, and `size` from this.
 */
export function buildGlobeQuery(filters: BaseFilters): string {
  const where = whereClause(filters);
  const minPm25Filter =
    filters.minPm25 && filters.minPm25 > 0
      ? `AND station_id IN (
            SELECT station_id FROM v_station_latest
            WHERE pollutant = 'pm25' AND value >= ${filters.minPm25}
          )`
      : '';
  return `
    SELECT
      longitude,
      latitude,
      station_id,
      station_name,
      city,
      country,
      region,
      value,
      value AS size,
      station_name || ' — ' || round(value, 1) AS label,
      strftime(ts, '%Y-%m-%dT%H:%M:%SZ') AS timestamp
    FROM v_station_latest
    WHERE pollutant = '${filters.pollutant}'
      ${where}
      ${minPm25Filter}
    ORDER BY value DESC
  `;
}

/**
 * Time-series query: daily mean of every pollutant at the selected stations.
 * If nothing is selected we show the global daily median (so the chart is
 * never empty). Returns one row per (day, pollutant).
 */
export function buildTimeSeriesQuery(opts: {
  selectedStationIds: number[];
}): string {
  const sids = opts.selectedStationIds;
  if (sids.length === 0) {
    return `
      SELECT
        day,
        pollutant,
        median(value) AS value
      FROM v_daily
      GROUP BY day, pollutant
      ORDER BY day
    `;
  }
  return `
    SELECT
      day,
      pollutant,
      avg(value) AS value
    FROM v_daily
    WHERE station_id IN (${sids.join(', ')})
    GROUP BY day, pollutant
    ORDER BY day
  `;
}

/**
 * Top-movers query: stations whose active-pollutant value rose the most
 * over the last 24 hours, restricted to the current filters.
 *
 * Uses a window function over the hourly fact table so DuckDB can really
 * earn its keep — this query would be hideous in JS.
 */
export function buildTopMoversQuery(filters: BaseFilters): string {
  const where = whereClause(filters);
  return `
    WITH hourly AS (
      SELECT
        station_id,
        station_name,
        city,
        country,
        region,
        ts,
        value,
        value - lag(value, 24) OVER (
          PARTITION BY station_id
          ORDER BY ts
        ) AS delta_24h
      FROM measurements
      WHERE pollutant = '${filters.pollutant}'
        ${where}
    ),
    latest AS (
      SELECT
        station_id,
        station_name,
        city,
        country,
        region,
        last(value ORDER BY ts) AS value,
        last(delta_24h ORDER BY ts) AS delta_24h
      FROM hourly
      GROUP BY station_id, station_name, city, country, region
    )
    SELECT
      station_id,
      station_name,
      city,
      country,
      round(value, 1) AS value,
      round(delta_24h, 1) AS delta_24h
    FROM latest
    WHERE delta_24h IS NOT NULL
    ORDER BY abs(delta_24h) DESC NULLS LAST
    LIMIT 25
  `;
}

/**
 * Per-station detail query: last 14 days of hourly readings for every
 * pollutant at the selected station, used by the StationDetailPanel
 * sparkline grid.
 */
export function buildStationDetailQuery(stationId: number): string {
  return `
    SELECT
      ts,
      pollutant,
      value
    FROM measurements
    WHERE station_id = ${stationId}
      AND ts >= (SELECT max(ts) - INTERVAL 14 DAY FROM measurements)
    ORDER BY pollutant, ts
  `;
}

/**
 * Returns one row per station with all six pollutant columns, used by the
 * scatter plot for cross-pollutant comparison.
 */
export function buildScatterQuery(filters: BaseFilters): string {
  const where = whereClause(filters);
  return `
    SELECT
      station_id,
      station_name,
      city,
      country,
      region,
      day,
      pm25,
      pm10,
      o3,
      no2,
      so2,
      co
    FROM v_daily_wide
    WHERE pm25 IS NOT NULL AND o3 IS NOT NULL
      ${where ? `AND TRUE ${where}` : ''}
  `;
}
