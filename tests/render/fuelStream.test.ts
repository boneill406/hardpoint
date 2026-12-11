import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../src/sim/core/Vec2';
import { streamSpots } from '../../src/render/vfx/fuelStream';

const drop = (id: number, owner: number, x: number, height = 1) => ({
  id,
  owner,
  position: new Vec2(x, 0),
  height,
});

describe('streamSpots', () => {
  it('fills the gap between consecutive droplets every spacing u', () => {
    const spots = streamSpots([drop(1, 9, 0), drop(2, 9, 0.5)], 0.1, 2);
    const xs = spots.map((spot) => spot.position.x);
    expect(xs.length).toBe(6);
    expect(xs.slice(1, 5).map((x) => Number(x.toFixed(6)))).toEqual([0.1, 0.2, 0.3, 0.4]);
  });

  it('blends height along the gap', () => {
    const spots = streamSpots([drop(1, 9, 0, 1), drop(2, 9, 1, 0)], 0.5, 2);
    expect(spots[1]?.height).toBeCloseTo(0.5, 9);
  });

  it("never joins two tanks' streams, or droplets far apart", () => {
    expect(streamSpots([drop(1, 9, 0), drop(2, 8, 0.5)], 0.1, 2)).toHaveLength(2);
    expect(streamSpots([drop(1, 9, 0), drop(2, 9, 5)], 0.1, 2)).toHaveLength(2);
  });

  it('joins droplets in firing order whatever order they arrive in', () => {
    const spots = streamSpots([drop(3, 9, 1), drop(1, 9, 0), drop(2, 9, 0.5)], 0.25, 2);
    const xs = spots.map((spot) => spot.position.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });
});
