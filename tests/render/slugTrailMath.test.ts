import { describe, expect, it } from 'vitest';
import { SLUG_TRAIL } from '../../src/render/vfx/effects';
import { slugTrailLook } from '../../src/render/vfx/slugTrailMath';

describe('slug trail look', () => {
  it('holds full brightness, width and cyan for the hold time', () => {
    const look = slugTrailLook(SLUG_TRAIL.hold * 0.9);
    expect(look.opacity).toBe(SLUG_TRAIL.opacity);
    expect(look.width).toBe(1);
    expect(look.colour).toEqual(SLUG_TRAIL.colour.start);
  });

  it('half way through the fade it is half as bright, narrower and bluer', () => {
    const look = slugTrailLook(SLUG_TRAIL.hold + SLUG_TRAIL.fade / 2);
    expect(look.opacity).toBeCloseTo(SLUG_TRAIL.opacity / 2, 9);
    expect(look.width).toBeCloseTo((1 + SLUG_TRAIL.endWidth) / 2, 9);
    expect(look.colour[1]).toBeLessThan(SLUG_TRAIL.colour.start[1]);
    expect(look.colour[1]).toBeGreaterThan(SLUG_TRAIL.colour.end[1]);
  });

  it('is gone at the end of the fade, at its narrowest and deepest blue', () => {
    const look = slugTrailLook(SLUG_TRAIL.hold + SLUG_TRAIL.fade + 1);
    expect(look.opacity).toBe(0);
    expect(look.width).toBeCloseTo(SLUG_TRAIL.endWidth, 9);
    expect(look.colour[0]).toBeCloseTo(SLUG_TRAIL.colour.end[0], 9);
    expect(look.colour[2]).toBeCloseTo(SLUG_TRAIL.colour.end[2], 9);
  });
});
