/**
 * Region / country / minimum-PM2.5 filter sidebar.
 *
 * Every filter writes back to the airQuality slice; the GlobePanel,
 * TimeSeriesPanel and TopMoversPanel pick the changes up automatically
 * via their `useSql` queries which interpolate the slice's current
 * filter arrays.
 */

import {RoomPanel} from '@sqlrooms/room-shell';
import {Button, Checkbox, Slider} from '@sqlrooms/ui';
import {useRoomStore} from '../store';
import {COUNTRIES, REGIONS} from '../data/locations';

export const FiltersPanel = () => {
  const countryFilter = useRoomStore((s) => s.airQuality.countryFilter);
  const regionFilter = useRoomStore((s) => s.airQuality.regionFilter);
  const minPm25 = useRoomStore((s) => s.airQuality.minPm25);

  const setCountryFilter = useRoomStore((s) => s.airQuality.setCountryFilter);
  const setRegionFilter = useRoomStore((s) => s.airQuality.setRegionFilter);
  const setMinPm25 = useRoomStore((s) => s.airQuality.setMinPm25);

  const toggleCountry = (c: string) => {
    setCountryFilter(
      countryFilter.includes(c)
        ? countryFilter.filter((x: string) => x !== c)
        : [...countryFilter, c],
    );
  };

  const toggleRegion = (r: string) => {
    setRegionFilter(
      regionFilter.includes(r)
        ? regionFilter.filter((x: string) => x !== r)
        : [...regionFilter, r],
    );
  };

  const clearAll = () => {
    setCountryFilter([]);
    setRegionFilter([]);
    setMinPm25(0);
  };

  return (
    <RoomPanel type="filters">
      <div className="flex flex-col gap-3 p-1 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Filters
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[10px]"
            onClick={clearAll}
          >
            Clear
          </Button>
        </div>

        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            Region
          </div>
          <div className="flex flex-col gap-1">
            {REGIONS.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-center gap-2 text-[11px]"
              >
                <Checkbox
                  checked={regionFilter.includes(r)}
                  onCheckedChange={() => toggleRegion(r)}
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            Country
          </div>
          <div className="grid max-h-32 grid-cols-3 gap-1 overflow-auto pr-1">
            {COUNTRIES.map((c) => (
              <Button
                key={c}
                size="sm"
                variant={countryFilter.includes(c) ? 'default' : 'secondary'}
                onClick={() => toggleCountry(c)}
                className="h-6 px-1 text-[10px]"
              >
                {c}
              </Button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Min PM2.5 (µg/m³)</span>
            <span className="font-mono normal-case text-foreground">
              {minPm25.toFixed(0)}
            </span>
          </div>
          <Slider
            min={0}
            max={150}
            step={5}
            value={[minPm25]}
            onValueChange={(v: number[]) => setMinPm25(v[0] ?? 0)}
          />
        </div>
      </div>
    </RoomPanel>
  );
};
