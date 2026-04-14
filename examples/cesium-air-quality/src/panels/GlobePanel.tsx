/**
 * Cesium globe panel for the air-quality demo.
 *
 * Wraps the package's CesiumPanel and additionally:
 *  - rewrites the SQL of the entity layer whenever the active pollutant
 *    or filter set in the airQuality slice changes (so the dots reflect
 *    the user's current dimension choice without re-creating the layer)
 *  - flies the camera to a clicked station and pushes it into the
 *    airQuality slice's `selectedStationIds`
 */

import {useEffect} from 'react';
import {CesiumPanel} from '@sqlrooms/cesium';
import {useStoreWithCesium} from '@sqlrooms/cesium';
import {
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  type ScreenSpaceEventHandler as ScreenSpaceEventHandlerType,
} from 'cesium';
import {useRoomStore} from '../store';
import {buildGlobeQuery} from '../queries/airQualityQueries';
import {STATIONS} from '../data/locations';

const LAYER_ID = 'air-quality-stations';

export const GlobePanel = () => {
  const updateLayer = useStoreWithCesium((s) => s.cesium.updateLayer);
  const viewer = useStoreWithCesium((s) => s.cesium.viewer);

  const activePollutant = useRoomStore((s) => s.airQuality.activePollutant);
  const countryFilter = useRoomStore((s) => s.airQuality.countryFilter);
  const regionFilter = useRoomStore((s) => s.airQuality.regionFilter);
  const minPm25 = useRoomStore((s) => s.airQuality.minPm25);
  const selectedStationIds = useRoomStore(
    (s) => s.airQuality.selectedStationIds,
  );
  const toggleStationSelection = useRoomStore(
    (s) => s.airQuality.toggleStationSelection,
  );

  // Rewrite the layer query whenever a relevant dimension changes
  useEffect(() => {
    updateLayer(LAYER_ID, {
      sqlQuery: buildGlobeQuery({
        pollutant: activePollutant,
        countries: countryFilter,
        regions: regionFilter,
        minPm25,
      }),
    });
  }, [activePollutant, countryFilter, regionFilter, minPm25, updateLayer]);

  // Click handler: pick an entity, push its station_id into the slice
  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;
    const handler: ScreenSpaceEventHandlerType = new ScreenSpaceEventHandler(
      viewer.scene.canvas,
    );
    handler.setInputAction(
      (click: ScreenSpaceEventHandlerType.PositionedEvent) => {
        const picked = viewer.scene.pick(click.position);
        const name = picked?.id?.name as string | undefined;
        if (!name) return;
        const sid = guessStationIdFromName(name);
        if (sid != null) toggleStationSelection(sid);
      },
      ScreenSpaceEventType.LEFT_CLICK,
    );
    return () => {
      handler.destroy();
    };
  }, [viewer, toggleStationSelection]);

  // Highlight selected entities (cheap and useful: bigger outline)
  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;
    const ids = new Set(selectedStationIds);
    viewer.entities.values.forEach((entity) => {
      const name = entity.name as string | undefined;
      if (!name) return;
      const sid = guessStationIdFromName(name);
      if (sid != null && entity.point) {
        const isSelected = ids.has(sid);
        // outlineWidth is a Property; just set the value
        (
          entity.point as unknown as {
            outlineWidth: {setValue: (v: number) => void};
          }
        ).outlineWidth.setValue(isSelected ? 4 : 1);
      }
    });
  }, [selectedStationIds, viewer]);

  return <CesiumPanel />;
};

/**
 * The Cesium entity layer encodes the row label as
 * `<station_name> — <value> µg/m³`. We don't have the station_id directly
 * on the entity (the package's mapping doesn't expose it yet), so we map
 * back via the curated stations list.
 *
 * This is a soft coupling — if the station list changes the click handler
 * keeps working as long as the layer query selects `station_name`.
 */
const NAME_TO_ID = new Map<string, number>(
  STATIONS.map((s) => [`${s.name}`, s.id]),
);

function guessStationIdFromName(name: string): number | null {
  // Label format we use: `<station_name> — <value> µg/m³`
  const head = name.split('—')[0]?.trim();
  if (!head) return null;
  return NAME_TO_ID.get(head) ?? null;
}
