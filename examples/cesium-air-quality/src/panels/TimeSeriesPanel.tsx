/**
 * Multi-pollutant time series for the currently-selected station(s).
 *
 * If no station is selected, shows the global daily median for each
 * pollutant — so the chart is never empty and the user has a baseline
 * to compare against once they click a station on the globe.
 */

import {useMemo} from 'react';
import {VegaLiteChart, type VisualizationSpec} from '@sqlrooms/vega';
import {useRoomStore} from '../store';
import {buildTimeSeriesQuery} from '../queries/airQualityQueries';
import {POLLUTANT_LABELS, type Pollutant} from '../data/locations';

const POLLUTANT_COLORS = {
  pm25: '#ff6b6b',
  pm10: '#ffa94d',
  o3: '#69db7c',
  no2: '#4dabf7',
  so2: '#cc5de8',
  co: '#ffd43b',
} as const;

export const TimeSeriesPanel = () => {
  const selectedStationIds = useRoomStore(
    (s) => s.airQuality.selectedStationIds,
  );
  const activePollutant = useRoomStore((s) => s.airQuality.activePollutant);

  const sql = useMemo(
    () => buildTimeSeriesQuery({selectedStationIds}),
    [selectedStationIds],
  );

  const title =
    selectedStationIds.length === 0
      ? 'Global daily median (click a station to focus)'
      : `Daily mean — ${selectedStationIds.length} station${selectedStationIds.length > 1 ? 's' : ''} selected`;

  // Vega-Lite spec: faceted multi-line, one row per pollutant so units
  // don't get squashed onto a shared y-axis.
  // The spec literal is broader than VisualizationSpec's input type
  // (e.g. fontWeight: 'normal' as string), so we cast at the boundary.
  const spec = useMemo<VisualizationSpec>(
    () =>
      ({
        $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
        title,
        facet: {
          row: {
            field: 'pollutant',
            type: 'nominal',
            header: {
              labelFontSize: 11,
              labelColor: '#aaa',
              title: null,
              labelExpr: `{
              pm25: 'PM2.5',
              pm10: 'PM10',
              o3:  'O3',
              no2: 'NO2',
              so2: 'SO2',
              co:  'CO'
            }[datum.value]`,
            },
            sort: ['pm25', 'pm10', 'o3', 'no2', 'so2', 'co'],
          },
        },
        spec: {
          width: 'container' as const,
          height: 50,
          layer: [
            {
              mark: {type: 'line' as const, interpolate: 'monotone' as const},
              encoding: {
                x: {
                  field: 'day',
                  type: 'temporal' as const,
                  axis: {labelFontSize: 9, title: null, labelColor: '#888'},
                },
                y: {
                  field: 'value',
                  type: 'quantitative' as const,
                  axis: {labelFontSize: 9, title: null, labelColor: '#888'},
                },
                color: {
                  field: 'pollutant',
                  type: 'nominal' as const,
                  scale: {
                    domain: Object.keys(POLLUTANT_COLORS),
                    range: Object.values(POLLUTANT_COLORS),
                  },
                  legend: null,
                },
                opacity: {
                  condition: {
                    test: `datum.pollutant == '${activePollutant}'`,
                    value: 1,
                  },
                  value: 0.35,
                },
                strokeWidth: {
                  condition: {
                    test: `datum.pollutant == '${activePollutant}'`,
                    value: 2.5,
                  },
                  value: 1.2,
                },
              },
            },
          ],
        },
        resolve: {scale: {y: 'independent' as const}},
        config: {
          background: 'transparent',
          view: {stroke: 'transparent'},
          axis: {gridColor: '#222', domainColor: '#333', tickColor: '#333'},
          title: {color: '#ccc', fontSize: 11, fontWeight: 'normal'},
        },
      }) as VisualizationSpec,
    [title, activePollutant],
  );

  return (
    <div className="flex h-full w-full flex-col p-2">
      <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
        <span>Time series</span>
        <span className="text-[10px]">
          highlighted: {POLLUTANT_LABELS[activePollutant as Pollutant]}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <VegaLiteChart sqlQuery={sql} spec={spec} />
      </div>
    </div>
  );
};
