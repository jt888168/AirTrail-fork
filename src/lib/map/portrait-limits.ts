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

/**
 * How close the center gets to the top or bottom of the world, as a share of
 * its height. The colors past the poles come from the map next to the center.
 */
const EDGE = 0.01;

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

  const { x, y } = MercatorCoordinate.fromLngLat(center);
  const constrainedY = clamp(y, EDGE, 1 - EDGE);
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
  const resetLimits = () => {
    map.setTransformConstrain(null);
    // What svelte-maplibre starts with; null would be -2.
    map.setMinZoom(0);
  };
  const update = () => {
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    if (height <= width) return resetLimits();
    map.setTransformConstrain((center, zoom) => {
      const { top = 0, bottom = 0 } = map.getPadding();
      const usableHeight = height - top - bottom;
      const maxZoom = map.getMaxZoom();
      return constrainPortraitView(
        { width, usableHeight, maxZoom },
        center,
        zoom,
      );
    });
    map.setMinZoom(null);
  };

  update();
  map.on('resize', update);
  return () => {
    map.off('resize', update);
    resetLimits();
  };
};
