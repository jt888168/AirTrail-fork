import {
  LngLat,
  MercatorCoordinate,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';

import { bindPortraitLimits, constrainPortraitView } from './portrait-limits';

const phone = { width: 390, usableHeight: 724, maxZoom: 22 };

describe('constrainPortraitView', () => {
  it('zooms out until one world fits across the screen', () => {
    const { zoom } = constrainPortraitView(phone, new LngLat(0, 0), -2);
    expect(512 * 2 ** zoom).toBeCloseTo(390);
  });

  it('keeps a world shorter than the view entirely in it', () => {
    const inView = new LngLat(10, 40);
    expect(constrainPortraitView(phone, inView, -2).center).toBe(inView);

    // The south pole stays on the lower edge of the 724 usable pixels.
    const { center } = constrainPortraitView(phone, new LngLat(10, 85), -2);
    expect(MercatorCoordinate.fromLngLat(center).y * 390).toBeCloseTo(28);
  });

  it('keeps the poles out of view when zoomed in', () => {
    const { center } = constrainPortraitView(phone, new LngLat(200, 80), 1);
    expect(center.lng).toBe(200);
    expect(MercatorCoordinate.fromLngLat(center).y * 1024).toBeCloseTo(362);
  });

  it('leaves other views alone', () => {
    const center = new LngLat(-122.4, 37.6);
    expect(constrainPortraitView(phone, center, 6)).toEqual({
      center,
      zoom: 6,
    });
  });
});

describe('bindPortraitLimits', () => {
  it("keeps MapLibre's own limits unless the map is higher than wide", () => {
    const container = { clientWidth: 1440, clientHeight: 900 };
    const handlers = new Map<string, () => void>();
    const map = {
      getContainer: () => container,
      setTransformConstrain: vi.fn(),
      setMinZoom: vi.fn(),
      on: (event: string, handler: () => void) => handlers.set(event, handler),
      off: (event: string) => handlers.delete(event),
    };
    const unbind = bindPortraitLimits(map as unknown as MapLibreMap);
    expect(map.setTransformConstrain).toHaveBeenLastCalledWith(null);
    expect(map.setMinZoom).toHaveBeenLastCalledWith(0);

    Object.assign(container, { clientWidth: 390, clientHeight: 844 });
    handlers.get('resize')?.();
    expect(map.setTransformConstrain).toHaveBeenLastCalledWith(
      expect.any(Function),
    );
    expect(map.setMinZoom).toHaveBeenLastCalledWith(null);

    unbind();
    expect(map.setTransformConstrain).toHaveBeenLastCalledWith(null);
    expect(map.setMinZoom).toHaveBeenLastCalledWith(0);
    expect(handlers.size).toBe(0);
  });
});
