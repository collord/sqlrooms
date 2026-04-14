/**
 * Detail panel for the currently-selected station.
 *
 * Shows: name, city, region, current value of the active pollutant, and
 * a 14-day per-pollutant sparkline grid (one inline mini-chart per
 * pollutant). Sparklines are drawn with a tiny SVG-from-scratch helper
 * because pulling in a charting lib for six 80px-wide lines is overkill.
 *
 * Multi-station selection collapses to a count + clear button.
 */

import {useMemo} from 'react';
import {useSql} from '@sqlrooms/duckdb';
import {RoomPanel} from '@sqlrooms/room-shell';
import {Button} from '@sqlrooms/ui';
import {useRoomStore} from '../store';
import {
  POLLUTANT_LABELS,
  POLLUTANT_UNITS,
  POLLUTANTS,
  STATIONS,
  type Pollutant,
} from '../data/locations';
import {buildStationDetailQuery} from '../queries/airQualityQueries';

const STATION_BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

interface DetailRow {
  ts: bigint | number | Date;
  pollutant: string;
  value: number;
}

export const StationDetailPanel = () => {
  const selectedStationIds = useRoomStore(
    (s) => s.airQuality.selectedStationIds,
  );
  const clearSelection = useRoomStore((s) => s.airQuality.clearSelection);
  const activePollutant = useRoomStore((s) => s.airQuality.activePollutant);

  if (selectedStationIds.length === 0) {
    return (
      <RoomPanel type="station">
        <div className="p-1 text-[11px] text-muted-foreground">
          No station selected. Click a station on the globe or brush the scatter
          plot.
        </div>
      </RoomPanel>
    );
  }

  if (selectedStationIds.length > 1) {
    return (
      <RoomPanel type="station">
        <div className="flex flex-col gap-2 p-1 text-xs">
          <div className="text-[11px] text-muted-foreground">
            {selectedStationIds.length} stations selected
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 text-[11px]"
            onClick={clearSelection}
          >
            Clear selection
          </Button>
        </div>
      </RoomPanel>
    );
  }

  const id = selectedStationIds[0]!;
  const station = STATION_BY_ID.get(id);

  return (
    <RoomPanel type="station">
      <div className="flex flex-col gap-3 p-1 text-xs">
        {station && (
          <div>
            <div className="text-sm font-semibold">{station.name}</div>
            <div className="text-[10px] text-muted-foreground">
              {station.city}, {station.country} · {station.region}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {station.lat.toFixed(2)}°, {station.lon.toFixed(2)}°
            </div>
          </div>
        )}

        <SparklineGrid stationId={id} activePollutant={activePollutant} />

        <Button
          size="sm"
          variant="ghost"
          className="h-6 text-[10px]"
          onClick={clearSelection}
        >
          Deselect
        </Button>
      </div>
    </RoomPanel>
  );
};

function SparklineGrid({
  stationId,
  activePollutant,
}: {
  stationId: number;
  activePollutant: Pollutant;
}) {
  const sql = useMemo(() => buildStationDetailQuery(stationId), [stationId]);
  const result = useSql<DetailRow>({query: sql});

  const byPollutant = useMemo(() => {
    const out = new Map<string, number[]>();
    if (!result.data) return out;
    const rows = result.data.toArray();
    for (const row of rows) {
      const arr = out.get(row.pollutant) ?? [];
      arr.push(Number(row.value));
      out.set(row.pollutant, arr);
    }
    return out;
  }, [result.data]);

  if (result.isLoading) {
    return (
      <div className="text-[10px] text-muted-foreground">
        Loading sparklines…
      </div>
    );
  }
  if (result.error) {
    return (
      <div className="text-[10px] text-red-400">{result.error.message}</div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {POLLUTANTS.map((p) => {
        const values = byPollutant.get(p) ?? [];
        const last = values.length > 0 ? values[values.length - 1]! : 0;
        return (
          <div
            key={p}
            className={`flex flex-col gap-0.5 rounded border px-1.5 py-1 ${
              p === activePollutant ? 'border-orange-500' : 'border-border'
            }`}
          >
            <div className="flex items-baseline justify-between text-[10px]">
              <span className="text-muted-foreground">
                {POLLUTANT_LABELS[p]}
              </span>
              <span className="font-mono">{last.toFixed(1)}</span>
            </div>
            <Sparkline values={values} highlight={p === activePollutant} />
            <div className="text-[9px] text-muted-foreground">
              {POLLUTANT_UNITS[p]}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Sparkline({
  values,
  highlight,
}: {
  values: number[];
  highlight: boolean;
}) {
  const w = 90;
  const h = 22;
  if (values.length < 2) {
    return <div style={{width: w, height: h}} />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = w / (values.length - 1);
  const points = values
    .map(
      (v, i) =>
        `${(i * step).toFixed(1)},${(h - ((v - min) / range) * h).toFixed(1)}`,
    )
    .join(' ');

  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke={highlight ? '#ff8a4d' : '#888'}
        strokeWidth={highlight ? 1.4 : 1}
      />
    </svg>
  );
}
