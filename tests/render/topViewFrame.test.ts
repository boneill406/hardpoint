import { describe, expect, it } from 'vitest';
import { topShade, topViewFrame } from '../../src/render/topViewFrame';

describe('topViewFrame (the hull compass, C10)', () => {
  it('is centered on the pivot: half the square reaches the farthest point along x or z', () => {
    const points = [
      { x: -1, z: -3 },
      { x: 1.5, z: 2 },
    ];
    const frame = topViewFrame(points, { x: 0, z: 0.5 });
    expect(frame.half).toBeCloseTo(3.5);
    expect(frame.radius).toBeCloseTo(Math.hypot(1, 3.5));
  });

  it('is empty for no points', () => {
    expect(topViewFrame([], { x: 2, z: 2 })).toEqual({ half: 0, radius: 0 });
  });
});

describe('topShade', () => {
  it('lights tops fully, walls least, whichever way a face is wound', () => {
    expect(topShade(1)).toBe(1);
    expect(topShade(-1)).toBe(1);
    expect(topShade(0)).toBeCloseTo(0.55);
    expect(topShade(0.5)).toBeGreaterThan(topShade(0.2));
  });
});
