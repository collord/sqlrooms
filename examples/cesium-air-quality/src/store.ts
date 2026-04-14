/**
 * Room store for the Air Quality Explorer example.
 *
 * Composes six slices into a single store:
 *   - room shell        (panels, layout, lifecycle)
 *   - duckdb            (the WASM database)
 *   - cesium            (3D globe + clock)
 *   - mosaic            (cross-filter brushing for the scatter)
 *   - sql editor        (power-user modal)
 *   - air quality       (shared dimensions + dataset loader)
 *
 * The slice initialization order is handled by the room base slice's
 * Promise.all over each slice's `initialize()`. Inside each slice the
 * loaders await `db.getConnector()`, which is idempotent, so it's safe
 * for several slices to seed concurrently.
 */

import {
  createRoomStore,
  createRoomShellSlice,
  type RoomShellSliceState,
  MAIN_VIEW,
} from '@sqlrooms/room-shell';
import {
  createCesiumSlice,
  type CesiumSliceState,
  createDefaultCesiumConfig,
} from '@sqlrooms/cesium';
import {createWasmDuckDbConnector} from '@sqlrooms/duckdb';
import {createMosaicSlice} from '@sqlrooms/mosaic';
import type {MosaicSliceState} from '@sqlrooms/mosaic/dist/MosaicSlice';
import {
  createSqlEditorSlice,
  type SqlEditorSliceState,
} from '@sqlrooms/sql-editor';
import {Globe, SlidersHorizontal, Wind, MapPin, Activity} from 'lucide-react';
import {
  createAirQualitySlice,
  type AirQualitySliceState,
} from './slices/airQualitySlice';
import {MainView} from './panels/MainView';
import {PollutantPanel} from './panels/PollutantPanel';
import {FiltersPanel} from './panels/FiltersPanel';
import {StationDetailPanel} from './panels/StationDetailPanel';
import {TopMoversPanel} from './panels/TopMoversPanel';

export type RoomState = RoomShellSliceState &
  CesiumSliceState &
  MosaicSliceState &
  SqlEditorSliceState &
  AirQualitySliceState;

// ── Cesium configuration ────────────────────────────────────────────────────
//
// The globe layer queries `v_station_latest` which the airQuality slice
// builds during `initialize()`. The query references the active pollutant
// via DuckDB's `current_setting` — but rather than wire that up, we just
// re-issue the query from the GlobePanel when the active pollutant changes.
// (See panels/GlobePanel.tsx.) For the initial config we point at PM2.5
// and let the panel update the layer at runtime.

const baseCesiumConfig = createDefaultCesiumConfig();

const cesiumConfig = {
  ...baseCesiumConfig,
  cesium: {
    ...baseCesiumConfig.cesium,
    // Center on Eurasia — that's where the air-quality story is most dramatic.
    camera: {
      ...baseCesiumConfig.cesium.camera,
      longitude: 90,
      latitude: 30,
      height: 22_000_000,
    },
    layers: [
      {
        id: 'air-quality-stations',
        type: 'sql-entities' as const,
        visible: true,
        heightReference: 'CLAMP_TO_GROUND' as const,
        tableName: 'v_station_latest',
        // Initial query — the GlobePanel will replace this whenever the
        // active pollutant changes.
        sqlQuery: `
          SELECT
            longitude,
            latitude,
            station_id,
            station_name,
            city,
            country,
            value AS size,
            value AS color_value,
            value AS height_m,
            station_name || ' — ' || round(value, 1) || ' µg/m³' AS label,
            strftime(ts, '%Y-%m-%dT%H:%M:%SZ') AS timestamp
          FROM v_station_latest
          WHERE pollutant = 'pm25'
          ORDER BY value DESC
        `,
        columnMapping: {
          longitude: 'longitude',
          latitude: 'latitude',
          label: 'label',
          size: 'size',
        },
      },
    ],
    clock: {
      multiplier: 3600 * 6, // 6 hours per second; fits ~2yrs in ~5 minutes
      shouldAnimate: false,
      clockRange: 'LOOP_STOP' as const,
    },
    // The dataset is global; OSM is a perfectly reasonable basemap and
    // doesn't require an Ion token.
    terrain: false,
    baseLayerImagery: 'openstreetmap' as const,
  },
};

const connector = createWasmDuckDbConnector();

export const {roomStore, useRoomStore} = createRoomStore<RoomState>(
  (set, get, store) => ({
    ...createRoomShellSlice({
      connector,
      config: {
        title: 'Air Quality Explorer',
        // No external data sources — the airQuality slice seeds the
        // measurements table itself in initialize().
        dataSources: [],
      },
      layout: {
        panels: {
          [MAIN_VIEW]: {
            title: 'Workspace',
            icon: Globe,
            component: MainView,
            placement: 'main',
          },
          pollutant: {
            title: 'Pollutant',
            icon: Wind,
            component: PollutantPanel,
            placement: 'sidebar',
          },
          filters: {
            title: 'Filters',
            icon: SlidersHorizontal,
            component: FiltersPanel,
            placement: 'sidebar',
          },
          station: {
            title: 'Station',
            icon: MapPin,
            component: StationDetailPanel,
            placement: 'sidebar',
          },
          movers: {
            title: 'Top movers',
            icon: Activity,
            component: TopMoversPanel,
            placement: 'sidebar',
          },
        },
      },
    })(set, get, store),

    ...createCesiumSlice(cesiumConfig)(set, get, store),
    ...createMosaicSlice()(set, get, store),
    ...createSqlEditorSlice()(set, get, store),
    ...createAirQualitySlice()(set, get, store),
  }),
);
