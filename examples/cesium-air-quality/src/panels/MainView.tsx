/**
 * Composite main-area view: globe up top, time-series + scatter underneath.
 *
 * Why one custom component instead of nested mosaic panels?
 * The room shell's panel config expects flat panels keyed by name. Nesting
 * requires a custom view anyway, so we just split via flexbox here. This
 * keeps the layout easy to tweak and doesn't fight the layout composer.
 */

import {useRoomStore} from '../store';
import {SpinnerPane} from '@sqlrooms/ui';
import {GlobePanel} from './GlobePanel';
import {TimeSeriesPanel} from './TimeSeriesPanel';
import {ScatterPanel} from './ScatterPanel';

export const MainView = () => {
  const loadStatus = useRoomStore((s) => s.airQuality.loadStatus);
  const mosaicConn = useRoomStore((s) => s.mosaic.connection);

  if (loadStatus.status === 'loading') {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <SpinnerPane className="h-24 w-24" />
        <div className="absolute inset-0 flex items-center justify-center pt-32 text-sm text-muted-foreground">
          {loadStatus.phase}…
        </div>
      </div>
    );
  }

  if (loadStatus.status === 'error') {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-red-500">
        <div className="max-w-md text-center">
          <div className="mb-2 text-lg font-semibold">
            Failed to load air-quality data
          </div>
          <div className="font-mono text-xs">{loadStatus.error}</div>
        </div>
      </div>
    );
  }

  if (loadStatus.status === 'idle') {
    return (
      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
        Waiting for initialization…
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col">
      {/* Top: 3D globe */}
      <div className="relative min-h-0 flex-[3]">
        <GlobePanel />
      </div>

      {/* Bottom: time series + scatter side by side */}
      <div className="flex min-h-0 flex-[2] border-t border-border">
        <div className="flex min-h-0 flex-1 flex-col border-r border-border">
          <TimeSeriesPanel />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {mosaicConn.status === 'ready' ? (
            <ScatterPanel />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              Mosaic connecting…
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
