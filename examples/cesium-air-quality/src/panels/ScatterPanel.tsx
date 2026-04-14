/**
 * Mosaic-powered cross-pollutant scatter plot with interval brushing.
 *
 * Lifts the cross-filter pattern from examples/deckgl-mosaic/src/components/
 * filters/filterPlots.ts. The brush is a Mosaic `crossfilter` Selection that
 * other clients can subscribe to. When the user drags a selection rectangle
 * the plot pushes a SQL predicate to the coordinator and (a) the unfiltered
 * background histogram dims, (b) any other Mosaic client filtered by the
 * same brush re-runs its query.
 *
 * In this demo we additionally bridge the brush back into the airQuality
 * slice's `selectedStationIds`, so the globe and the time-series panel —
 * which are vanilla Zustand consumers, not Mosaic clients — react too.
 */

import {useMemo, useEffect, useRef} from 'react';
import {VgPlotChart, vg, useMosaicClient, Query, sql} from '@sqlrooms/mosaic';
import type {Table} from 'apache-arrow';
import {useRoomStore} from '../store';
import {STATIONS} from '../data/locations';

export const ScatterPanel = () => {
  const brush = useRoomStore((s) => s.mosaic.getSelection('scatter-brush'));
  const setSelectedStationIds = useRoomStore(
    (s) => s.airQuality.setSelectedStationIds,
  );
  const activePollutant = useRoomStore((s) => s.airQuality.activePollutant);

  // Choose the X axis based on the active pollutant: PM2.5 vs everything
  // else, except when PM2.5 is active — then we flip to PM10 vs O3 so the
  // scatter is always informative.
  const {xCol, yCol, xLabel, yLabel} = useMemo(() => {
    if (activePollutant === 'pm25')
      return {
        xCol: 'pm10',
        yCol: 'o3',
        xLabel: 'PM10 (µg/m³)',
        yLabel: 'O3 (ppb)',
      };
    if (activePollutant === 'pm10')
      return {
        xCol: 'pm25',
        yCol: 'no2',
        xLabel: 'PM2.5 (µg/m³)',
        yLabel: 'NO2 (ppb)',
      };
    if (activePollutant === 'o3')
      return {
        xCol: 'pm25',
        yCol: 'o3',
        xLabel: 'PM2.5 (µg/m³)',
        yLabel: 'O3 (ppb)',
      };
    if (activePollutant === 'no2')
      return {
        xCol: 'pm25',
        yCol: 'no2',
        xLabel: 'PM2.5 (µg/m³)',
        yLabel: 'NO2 (ppb)',
      };
    if (activePollutant === 'so2')
      return {
        xCol: 'pm25',
        yCol: 'so2',
        xLabel: 'PM2.5 (µg/m³)',
        yLabel: 'SO2 (ppb)',
      };
    return {
      xCol: 'pm25',
      yCol: 'co',
      xLabel: 'PM2.5 (µg/m³)',
      yLabel: 'CO (ppm)',
    };
  }, [activePollutant]);

  // Build the vgplot spec. The background layer plots all stations; the
  // foreground re-plots them filtered by the brush. The interval selector
  // wires user drags into the same brush.
  const plot = useMemo(() => {
    return vg.plot(
      vg.dot(vg.from('v_daily_wide'), {
        x: xCol,
        y: yCol,
        r: 2,
        fill: '#444',
        fillOpacity: 0.4,
      }),
      vg.dot(vg.from('v_daily_wide', {filterBy: brush}), {
        x: xCol,
        y: yCol,
        r: 3,
        fill: '#ff8a4d',
        fillOpacity: 0.9,
      }),
      vg.intervalXY({as: brush}),
      vg.xLabel(xLabel),
      vg.yLabel(yLabel),
      vg.xGrid(true),
      vg.yGrid(true),
      vg.colorScheme('warm'),
      vg.height(220),
      vg.width(380),
      vg.style({
        color: '#aaa',
        fontSize: 10,
        background: 'transparent',
      }),
      vg.margins({left: 38, right: 12, top: 12, bottom: 32}),
    );
  }, [brush, xCol, yCol, xLabel, yLabel]);

  // Bridge: whenever the brush changes, push the matching station_ids
  // into the airQuality slice so the rest of the app (globe + time series)
  // updates in lockstep.
  //
  // We subscribe through a Mosaic client whose query selects DISTINCT
  // station_id under the current filter. The `queryResult` callback fires
  // every time the brush updates, and we copy the IDs into the slice.
  const lastSelectionRef = useRef<string>('');

  useMosaicClient<Table>({
    selectionName: 'scatter-brush',
    query: (filter: unknown) =>
      Query.from('v_daily_wide')
        .select({station_id: sql`DISTINCT station_id`})
        .where(filter as never),
    queryResult: (table) => {
      if (!table) return;
      const ids: number[] = [];
      const col = table.getChild('station_id');
      if (col) {
        for (let i = 0; i < table.numRows; i++) {
          const v = col.get(i);
          if (typeof v === 'number') ids.push(v);
        }
      }
      // Avoid noise: only push when the set actually changes.
      const key = ids.sort((a, b) => a - b).join(',');
      if (key !== lastSelectionRef.current) {
        lastSelectionRef.current = key;
        // An empty or full brush means "no filter" — clear the selection
        // so the time series falls back to the global view.
        const isEverything = ids.length === 0 || ids.length === STATIONS.length;
        setSelectedStationIds(isEverything ? [] : ids);
      }
    },
  });

  useEffect(() => {
    // Reset selection when the active pollutant changes (the axes flip,
    // any leftover brush would be nonsense in the new coordinate space).
    return () => {
      lastSelectionRef.current = '';
    };
  }, [activePollutant]);

  return (
    <div className="flex h-full w-full flex-col p-2">
      <div className="mb-1 text-xs text-muted-foreground">
        Cross-pollutant scatter — drag to brush
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <VgPlotChart plot={plot} />
      </div>
    </div>
  );
};
