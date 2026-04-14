/**
 * Stations whose active-pollutant level moved the most over the last 24h.
 *
 * Driven by a window-function query over the hourly fact table — the kind
 * of SQL that's trivial in DuckDB and miserable in JS. Click a row to fly
 * the globe to that station and pin it as the selection.
 */

import {useMemo} from 'react';
import {useSql} from '@sqlrooms/duckdb';
import {RoomPanel} from '@sqlrooms/room-shell';
import {ScrollArea} from '@sqlrooms/ui';
import {ArrowDownRight, ArrowUpRight} from 'lucide-react';
import {useStoreWithCesium} from '@sqlrooms/cesium';
import {useRoomStore} from '../store';
import {buildTopMoversQuery} from '../queries/airQualityQueries';
import {POLLUTANT_LABELS, STATIONS, type Pollutant} from '../data/locations';

const STATION_BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

interface MoverRow {
  station_id: number;
  station_name: string;
  city: string;
  country: string;
  value: number;
  delta_24h: number;
}

export const TopMoversPanel = () => {
  const activePollutant = useRoomStore((s) => s.airQuality.activePollutant);
  const countryFilter = useRoomStore((s) => s.airQuality.countryFilter);
  const regionFilter = useRoomStore((s) => s.airQuality.regionFilter);
  const setSelectedStationIds = useRoomStore(
    (s) => s.airQuality.setSelectedStationIds,
  );
  const flyTo = useStoreWithCesium((s) => s.cesium.flyTo);

  const sql = useMemo(
    () =>
      buildTopMoversQuery({
        pollutant: activePollutant,
        countries: countryFilter,
        regions: regionFilter,
      }),
    [activePollutant, countryFilter, regionFilter],
  );

  const result = useSql<MoverRow>({query: sql});
  const rows = useMemo(() => result.data?.toArray() ?? [], [result.data]);

  const onRowClick = (row: MoverRow) => {
    const station = STATION_BY_ID.get(row.station_id);
    if (station) flyTo(station.lon, station.lat, 1_500_000);
    setSelectedStationIds([row.station_id]);
  };

  return (
    <RoomPanel type="movers">
      <div className="flex flex-col gap-1 p-1 text-xs">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Biggest 24h moves — {POLLUTANT_LABELS[activePollutant as Pollutant]}
        </div>
        {result.isLoading && (
          <div className="text-[10px] text-muted-foreground">Computing…</div>
        )}
        {result.error && (
          <div className="text-[10px] text-red-400">{result.error.message}</div>
        )}
        <ScrollArea className="max-h-72">
          <div className="flex flex-col">
            {rows.map((row) => {
              const up = row.delta_24h > 0;
              return (
                <button
                  key={row.station_id}
                  onClick={() => onRowClick(row)}
                  className="flex items-center justify-between gap-2 rounded px-1 py-1 text-[11px] hover:bg-accent"
                >
                  <div className="flex min-w-0 flex-col items-start">
                    <span className="truncate">{row.station_name}</span>
                    <span className="text-[9px] text-muted-foreground">
                      {row.city}, {row.country}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 font-mono">
                    <span className="text-muted-foreground">
                      {Number(row.value).toFixed(0)}
                    </span>
                    <span
                      className={`flex items-center gap-0.5 ${up ? 'text-red-400' : 'text-green-400'}`}
                    >
                      {up ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" />
                      )}
                      {Math.abs(Number(row.delta_24h)).toFixed(1)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </div>
    </RoomPanel>
  );
};
