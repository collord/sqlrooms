/**
 * Pollutant chooser + EPA AQI legend.
 *
 * One radio group; the active selection feeds every other panel through
 * the airQuality slice. The legend is purely informational — it shows the
 * PM2.5 → AQI band mapping so the user can interpret the globe colors.
 */

import {RoomPanel} from '@sqlrooms/room-shell';
import {Button} from '@sqlrooms/ui';
import {useRoomStore} from '../store';
import {
  AQI_BANDS_PM25,
  POLLUTANT_LABELS,
  POLLUTANT_UNITS,
  POLLUTANTS,
  type Pollutant,
} from '../data/locations';

export const PollutantPanel = () => {
  const active = useRoomStore((s) => s.airQuality.activePollutant);
  const setActive = useRoomStore((s) => s.airQuality.setActivePollutant);

  return (
    <RoomPanel type="pollutant">
      <div className="flex flex-col gap-3 p-1 text-xs">
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            Active pollutant
          </div>
          <div className="grid grid-cols-3 gap-1">
            {POLLUTANTS.map((p: Pollutant) => (
              <Button
                key={p}
                size="sm"
                variant={active === p ? 'default' : 'secondary'}
                onClick={() => setActive(p)}
                className="h-7 px-1 text-[11px]"
              >
                {POLLUTANT_LABELS[p]}
              </Button>
            ))}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">
            Units: {POLLUTANT_UNITS[active as Pollutant]}
          </div>
        </div>

        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            PM2.5 AQI bands (µg/m³)
          </div>
          <div className="flex flex-col gap-[2px]">
            {AQI_BANDS_PM25.map((band, i) => {
              const lo = i === 0 ? 0 : AQI_BANDS_PM25[i - 1]!.max;
              return (
                <div
                  key={band.label}
                  className="flex items-center gap-2 text-[10px]"
                >
                  <div
                    className="h-3 w-4 rounded-sm border border-black/30"
                    style={{background: band.color}}
                  />
                  <div className="flex-1">{band.label}</div>
                  <div className="font-mono text-muted-foreground">
                    {lo}–{band.max}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </RoomPanel>
  );
};
