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
  it('a glob at every droplet and one halfway to the next', () => {
    const spots = streamSpots([drop(1, 9, 0, 1), drop(2, 9, 0.4, 0)], 1, 0.8);
    expect(spots.map((spot) => spot.position.x)).toEqual([0, 0.2, 0.4]);
    expect(spots[1]?.height).toBeCloseTo(0.5, 9);
  });

  it("nothing in between two tanks' streams, or droplets far apart", () => {
    expect(streamSpots([drop(1, 9, 0), drop(2, 8, 0.4)], 1, 0.8)).toHaveLength(2);
    expect(streamSpots([drop(1, 9, 0), drop(2, 9, 2)], 1, 0.8)).toHaveLength(2);
  });

  it('goes in firing order whatever order droplets arrive in', () => {
    const spots = streamSpots([drop(3, 9, 0.8), drop(1, 9, 0), drop(2, 9, 0.4)], 1, 0.8);
    const xs = spots.map((spot) => Number(spot.position.x.toFixed(9)));
    expect(xs).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });
});
