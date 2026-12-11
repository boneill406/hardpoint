import { describe, expect, it } from 'vitest';
import { jaggedRing } from '../../src/render/vfx/jaggedRing';

describe('jaggedRing', () => {
  it('with no jitter, the points sit on the circle, evenly round it', () => {
    const points = jaggedRing(8, 5, 0.4, () => 0.5);
    expect(points).toHaveLength(8);
    for (const { x, z, height } of points) {
      expect(Math.hypot(x, z)).toBeCloseTo(5, 9);
      expect(height).toBeCloseTo(0, 9);
    }
    expect(points[2]?.x).toBeCloseTo(5, 9);
  });

  it('never strays further than the jitter (×1.8 at the kinks)', () => {
    let seed = 1;
    const random = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const { x, z } of jaggedRing(72, 5, 0.35, random)) {
      expect(Math.abs(Math.hypot(x, z) - 5)).toBeLessThanOrEqual(0.35 * 1.8 + 1e-9);
    }
  });
});
