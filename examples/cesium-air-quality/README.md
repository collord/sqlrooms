# Air Quality Explorer (`@sqlrooms/cesium` + Mosaic + Vega-Lite + DuckDB)

A coordinated-views demo built on SQLRooms that puts six panels on the
same DuckDB and lets them push each other around:

- **3D globe** (`@sqlrooms/cesium`) — one entity per monitoring station,
  colored and sized by the active pollutant. Click a station to focus it.
- **Time-series chart** (`@sqlrooms/vega`) — daily mean of every
  pollutant for the selected station(s), or the global median when nothing
  is selected. The active pollutant is highlighted.
- **Cross-pollutant scatter with brushing** (`@sqlrooms/mosaic`) — drag
  a rectangle to brush stations; the brush is a Mosaic crossfilter that
  bridges back into the room store, so the globe and time-series react
  too.
- **Pollutant chooser + AQI legend**, **filters** (region/country/PM2.5
  threshold), **station detail** with sparkline grid, and **top movers**
  (window-function query over the hourly fact table). All in the sidebar,
  all driven by the same shared slice.
- **SQL editor modal** (`@sqlrooms/sql-editor`) so you can hit the same
  DuckDB the panels are using.

The point of the demo is to show what SQLRooms is actually for:
**one DuckDB, many coordinated views, no ad-hoc plumbing**.

## Running

```bash
pnpm install
pnpm --filter example-cesium-air-quality dev
```

Open <http://localhost:5173>. The first time you load it, the air-quality
slice will spend a beat seeding DuckDB with ~3.8M synthetic-but-plausible
hourly readings (36 stations × 2 years × 6 pollutants). After that
everything is local — no network calls.

A Cesium Ion token is **optional**. Without one the globe falls back to
OpenStreetMap imagery, which is fine for the air-quality story. If you do
want world terrain and Bing imagery, copy `.env.example` to `.env` and
drop your token in:

```bash
cp .env.example .env
# then edit VITE_CESIUM_ION_TOKEN=...
```

## Data sources

There are three loader paths in `src/data/loader.ts`. The active one is
controlled by the `LOADER_MODE` constant at the top of that file.

### 1. `'synthetic'` — default

A single `CREATE TABLE measurements AS …` runs inside DuckDB on init and
produces a realistic-looking hourly dataset:

- 36 curated global monitoring sites (Beijing, Delhi, LA, London,
  Sao Paulo, …) — see `src/data/locations.ts`
- 2 years of hourly readings per station × 6 pollutants
- Per-station urbanity baseline + seasonal envelope + diurnal cycle +
  weekend dip + per-station noise

The numbers aren't real, but the shape is. Beijing winters peak,
California summers spike with wildfire season, Delhi never gets a break.
This path needs no network and loads in well under a second.

### 2. `'openaq-direct'` — opt-in, live OpenAQ archive

Set `LOADER_MODE = 'openaq-direct'` in `src/data/loader.ts`. On init the
slice fires parallel `read_csv()` queries against the OpenAQ open-data
S3 bucket (`s3://openaq-data-archive`) for the last 6 months × the
curated stations.

**Caveats:**

- The bucket only ships per-station, per-day `.csv.gz` files (no parquet,
  no manifest, no glob). For 36 stations × 6 months that's still ~6,500
  HTTP requests, which is the slowest part of the demo by far.
- CORS on the OpenAQ bucket isn't documented; if your browser refuses
  the fetches, the loader logs the failures and degrades gracefully —
  but you may end up with an empty table.
- Many station-days legitimately have no file (sensor outages); the
  loader passes `ignore_errors=true` so missing files are skipped.

This is the "try OpenAQ" path. It works, but it's a stress test of
DuckDB-WASM + httpfs more than it is a smooth demo.

### 3. Pre-built parquet (recommended for production)

If you'd rather load a single curated parquet from a stable URL (the way
`examples/cesium-app` does for the earthquake dataset), use the helper
script:

```bash
cd examples/cesium-air-quality
uv run scripts/build_openaq_dataset.py \
  --out air_quality.parquet \
  --months 12
```

(see `scripts/build_openaq_dataset.py`). Drop the resulting parquet on a
CDN or Hugging Face Datasets, then add a `dataSources` entry in
`src/store.ts` pointing at it and skip the slice's seeding step.

## How the cross-filter works

Three independent state systems sit on top of one DuckDB:

1. **Vanilla Zustand state** lives in `airQualitySlice.ts`. It holds
   `activePollutant`, `selectedStationIds`, `countryFilter`, `regionFilter`,
   `minPm25`. Panels read it via `useRoomStore(s => s.airQuality.…)`.

2. **`useSql` queries** in `TimeSeriesPanel`, `TopMoversPanel`,
   `StationDetailPanel`, and the Cesium entity layer interpolate the
   slice's current dimensions into their SQL. When you change the
   pollutant, every panel re-queries automatically.

3. **Mosaic's crossfilter** (`scatter-brush` in
   `mosaic.getSelection(...)`) sits underneath the scatter plot. Dragging
   a rectangle pushes a SQL predicate into the coordinator. A bridge
   client in `ScatterPanel.tsx` listens to that selection's results and
   copies the brushed station IDs back into the airQuality slice — so the
   non-Mosaic panels react too.

The wiring is intentional: the Mosaic graph handles the inside-Mosaic
brushing efficiently, and the bridge handles the outside-Mosaic case
without forcing every panel to become a Mosaic client.

## What lives where

```
src/
├── main.tsx              # Vite entry, Cesium Ion token
├── App.tsx               # ThemeProvider
├── Room.tsx              # RoomShell + sidebar + sql-editor modal
├── store.ts              # createRoomStore wiring 6 slices
├── slices/
│   └── airQualitySlice.ts   # shared dimensions + initialize()/loader
├── data/
│   ├── locations.ts         # 36 curated stations + pollutant metadata
│   └── loader.ts            # synthetic + openaq-direct seeders
├── queries/
│   └── airQualityQueries.ts # all SQL templates
└── panels/
    ├── MainView.tsx          # globe / chart split
    ├── GlobePanel.tsx        # CesiumPanel + active-pollutant sync + click bridge
    ├── TimeSeriesPanel.tsx   # @sqlrooms/vega faceted line chart
    ├── ScatterPanel.tsx      # @sqlrooms/mosaic vgplot + brush bridge
    ├── PollutantPanel.tsx    # radio + AQI legend (sidebar)
    ├── FiltersPanel.tsx      # region/country/min-PM2.5 (sidebar)
    ├── StationDetailPanel.tsx # selected station + sparkline grid (sidebar)
    └── TopMoversPanel.tsx    # window-function table (sidebar)
```

## Things to try

- Click a row in **Top movers** — the globe flies to that station, the
  station detail panel fills in, the time series rewinds to that station.
- Click a few stations on the globe — the time-series chart accumulates
  all of them.
- Switch the **active pollutant** to NO₂ — the globe recolors, the
  scatter plot's axes flip to a meaningful pair, the highlighted line in
  the time series moves, and "Top movers" recomputes against the new
  pollutant.
- Drag a brush in the **scatter** — the brushed station IDs propagate
  into the time series and the globe.
- Open the **SQL editor** (sidebar) and run e.g.
  `SELECT * FROM v_daily_wide ORDER BY pm25 DESC LIMIT 10`.

## License

Same as the rest of the SQLRooms repo (MIT).
