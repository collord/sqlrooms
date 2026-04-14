/**
 * The shared-state slice that every air-quality panel reads from.
 *
 * Keeping all dimensions (active pollutant, selection, date range, filters)
 * here is what makes the demo feel coordinated: change one knob and every
 * panel re-queries off the same source of truth.
 *
 * The slice's `initialize()` is also where dataset loading + query prefetch
 * happens. We block on the synthetic seed (or OpenAQ fetch), then fire all
 * the queries the panels will need in parallel so they're cache-warm by
 * the time the user can click anything.
 */

import {createSlice} from '@sqlrooms/room-shell';
import type {DuckDbSliceState} from '@sqlrooms/duckdb';
import {produce} from 'immer';
import type {StateCreator} from 'zustand';
import {seedDuckDb} from '../data/loader';
import type {Pollutant} from '../data/locations';

export type LoadStatus =
  | {status: 'idle'}
  | {status: 'loading'; phase: string}
  | {status: 'ready'; rowCount: number; loadedAt: number}
  | {status: 'error'; error: string};

export interface AirQualitySliceState {
  airQuality: {
    // ── shared dimensions every panel reads ─────────────────────────────
    activePollutant: Pollutant;
    selectedStationIds: number[];
    /** ISO date strings; null = full range */
    dateRange: [string | null, string | null];
    countryFilter: string[];
    regionFilter: string[];
    /** Min PM2.5 µg/m³ to include (used by AQI band slider) */
    minPm25: number;

    // ── load lifecycle ──────────────────────────────────────────────────
    loadStatus: LoadStatus;

    // ── actions ─────────────────────────────────────────────────────────
    setActivePollutant: (p: Pollutant) => void;
    setSelectedStationIds: (ids: number[]) => void;
    toggleStationSelection: (id: number) => void;
    clearSelection: () => void;
    setDateRange: (range: [string | null, string | null]) => void;
    setCountryFilter: (countries: string[]) => void;
    setRegionFilter: (regions: string[]) => void;
    setMinPm25: (v: number) => void;

    initialize: () => Promise<void>;
  };
}

type StoreSlices = AirQualitySliceState & DuckDbSliceState;

export function createAirQualitySlice(): StateCreator<AirQualitySliceState> {
  return createSlice<AirQualitySliceState, StoreSlices>((set, get) => ({
    airQuality: {
      activePollutant: 'pm25',
      selectedStationIds: [],
      dateRange: [null, null],
      countryFilter: [],
      regionFilter: [],
      minPm25: 0,
      loadStatus: {status: 'idle'},

      setActivePollutant: (p) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.activePollutant = p;
          }),
        ),

      setSelectedStationIds: (ids) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.selectedStationIds = ids;
          }),
        ),

      toggleStationSelection: (id) =>
        set((state) =>
          produce(state, (draft) => {
            const cur = draft.airQuality.selectedStationIds;
            const idx = cur.indexOf(id);
            if (idx >= 0) cur.splice(idx, 1);
            else cur.push(id);
          }),
        ),

      clearSelection: () =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.selectedStationIds = [];
          }),
        ),

      setDateRange: (range) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.dateRange = range;
          }),
        ),

      setCountryFilter: (countries) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.countryFilter = countries;
          }),
        ),

      setRegionFilter: (regions) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.regionFilter = regions;
          }),
        ),

      setMinPm25: (v) =>
        set((state) =>
          produce(state, (draft) => {
            draft.airQuality.minPm25 = v;
          }),
        ),

      initialize: async () => {
        const setPhase = (phase: string) =>
          set((state) =>
            produce(state, (draft) => {
              draft.airQuality.loadStatus = {status: 'loading', phase};
            }),
          );

        try {
          setPhase('Initializing DuckDB');
          // Make sure the connector is warm before we issue SQL.
          await get().db.getConnector();

          setPhase('Seeding measurements table');
          const {rowCount} = await seedDuckDb(get().db);

          setPhase('Pre-warming panel queries');
          // Fire all the queries the panels will hit on first render.
          // These run in parallel — DuckDB-WASM has a single connection so
          // they're serialized at the connector level, but kicking them off
          // here means the panels mount against an already-hot cache.
          await prewarmQueries(get().db);

          set((state) =>
            produce(state, (draft) => {
              draft.airQuality.loadStatus = {
                status: 'ready',
                rowCount,
                loadedAt: Date.now(),
              };
              // Default time bounds = full range from the data
              draft.airQuality.dateRange = [null, null];
            }),
          );
        } catch (err) {
          console.error('[airQuality] initialize failed', err);
          set((state) =>
            produce(state, (draft) => {
              draft.airQuality.loadStatus = {
                status: 'error',
                error: err instanceof Error ? err.message : String(err)!,
              };
            }),
          );
        }
      },
    },
  }));
}

/**
 * Pre-aggregations the panels will all want immediately:
 *  - per-station latest reading  (globe)
 *  - daily means per pollutant   (time series + scatter)
 *  - station list with counts    (filters / station detail)
 *
 * We materialize them as views so the panel queries stay cheap regardless
 * of how the underlying `measurements` table grows.
 */
async function prewarmQueries(db: DuckDbSliceState['db']): Promise<void> {
  const conn = await db.getConnector();
  await conn.query(`
    CREATE OR REPLACE VIEW v_station_latest AS
      SELECT
        station_id,
        pollutant,
        last(value ORDER BY ts) AS value,
        last(ts ORDER BY ts) AS ts,
        any_value(station_name) AS station_name,
        any_value(city) AS city,
        any_value(country) AS country,
        any_value(region) AS region,
        any_value(longitude) AS longitude,
        any_value(latitude) AS latitude
      FROM measurements
      GROUP BY station_id, pollutant;

    CREATE OR REPLACE VIEW v_daily AS
      SELECT
        station_id,
        any_value(station_name) AS station_name,
        any_value(city) AS city,
        any_value(country) AS country,
        any_value(region) AS region,
        any_value(longitude) AS longitude,
        any_value(latitude) AS latitude,
        date_trunc('day', ts) AS day,
        pollutant,
        avg(value) AS value
      FROM measurements
      GROUP BY station_id, date_trunc('day', ts), pollutant;

    CREATE OR REPLACE VIEW v_daily_wide AS
      SELECT
        station_id,
        any_value(station_name) AS station_name,
        any_value(city) AS city,
        any_value(country) AS country,
        any_value(region) AS region,
        day,
        avg(CASE WHEN pollutant = 'pm25' THEN value END) AS pm25,
        avg(CASE WHEN pollutant = 'pm10' THEN value END) AS pm10,
        avg(CASE WHEN pollutant = 'o3'   THEN value END) AS o3,
        avg(CASE WHEN pollutant = 'no2'  THEN value END) AS no2,
        avg(CASE WHEN pollutant = 'so2'  THEN value END) AS so2,
        avg(CASE WHEN pollutant = 'co'   THEN value END) AS co
      FROM v_daily
      GROUP BY station_id, day;
  `);

  // Touch each view so DuckDB's planner has them ready and any column
  // statistics get computed up front. We don't care about the result.
  await Promise.all([
    conn.query('SELECT count(*) FROM v_station_latest'),
    conn.query('SELECT count(*) FROM v_daily'),
    conn.query('SELECT count(*) FROM v_daily_wide'),
  ]);

  await db.refreshTableSchemas();
}
