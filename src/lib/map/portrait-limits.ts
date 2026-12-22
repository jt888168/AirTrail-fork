import {
  LngLat,
  MercatorCoordinate,
  type Map as MapLibreMap,
} from 'maplibre-gl';

export type PortraitView = {
  width: number;
  /** Height that the map's padding leaves. */
  usableHeight: number;
  maxZoom: number;
};

/** Pixels the whole world takes at zoom 0. */
const WORLD_SIZE = 512;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/**
 * MapLibre's limits for a flat map, except that zooming out stops once one
 * world fits across the screen rather than once it is as high as the screen.
 */
export const constrainPortraitView = (
  { width, usableHeight, maxZoom }: PortraitView,
  center: LngLat,
  requestedZoom: number,
) => {
  const smallestWorld = Math.min(width, Math.max(usableHeight, WORLD_SIZE));
  const zoom = clamp(
    requestedZoom,
    Math.log2(smallestWorld / WORLD_SIZE),
    maxZoom,
  );

  // Keep the poles out of view, or all of a world shorter than the view in it.
  const edge = usableHeight / 2 / (WORLD_SIZE * 2 ** zoom);
  const { x, y } = MercatorCoordinate.fromLngLat(center);
  const constrainedY = clamp(
    y,
    Math.min(edge, 1 - edge),
    Math.max(edge, 1 - edge),
  );
  if (constrainedY === y) return { center, zoom };
  const { lat } = new MercatorCoordinate(x, constrainedY).toLngLat();
  return { center: new LngLat(center.lng, lat), zoom };
};

/**
 * Lets a flat map that is higher than it is wide zoom out until the whole
 * world is on screen. MapLibre never lets the world get shorter than the map,
 * which on a phone leaves the sides of a worldwide log off screen.
 */
export const bindPortraitLimits = (map: MapLibreMap) => {
  const container = map.getContainer();
  const setLimits = (portrait: boolean) => {
    map.setTransformConstrain(
      portrait
        ? (center, zoom) => {
            const { top = 0, bottom = 0 } = map.getPadding();
            const view = {
              width: container.clientWidth,
              usableHeight: container.clientHeight - top - bottom,
              maxZoom: map.getMaxZoom(),
            };
            return constrainPortraitView(view, center, zoom);
          }
        : null,
    );
    map.setMinZoom(portrait ? null : 0);
  };
  const update = () =>
    setLimits(container.clientHeight > container.clientWidth);

  update();
  map.on('resize', update);
  // While the padding changes, `getPadding` is one step behind. Setting the
  // limits again applies them with the final padding.
  map.on('moveend', update);
  return () => {
    map.off('resize', update);
    map.off('moveend', update);
    setLimits(false);
  };
};
