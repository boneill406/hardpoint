import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../src/sim/core/Vec2';
import { streamSpots, type StreamShape } from '../../src/render/vfx/fuelStream';

const SHAPE: StreamShape = { spacing: 0.1, maxGap: 0.6, breakAt: 0.33, brokenBy: 0.55, jitter: 0 };

const drop = (id: number, owner: number, x: number, progress = 0.1, height = 1) => ({
  id,
  owner,
  position: new Vec2(x, 0),
  height,
  progress,
});

describe('streamSpots', () => {
  it('near the nozzle, fills the gap between consecutive droplets every spacing u', () => {
    const spots = streamSpots([drop(1, 9, 0), drop(2, 9, 0.5)], SHAPE);
    const xs = spots.map((spot) => spot.position.x);
    expect(xs.length).toBe(6);
    expect(xs.slice(1, 5).map((x) => Number(x.toFixed(6)))).toEqual([0.1, 0.2, 0.3, 0.4]);
  });

  it('blends height along the gap', () => {
    const spots = streamSpots([drop(1, 9, 0, 0.1, 1), drop(2, 9, 0.5, 0.1, 0)], {
      ...SHAPE,
      spacing: 0.25,
    });
    expect(spots[1]?.height).toBeCloseTo(0.5, 9);
  });

  it('breaks into separate drops past a third of the way', () => {
    expect(streamSpots([drop(1, 9, 0, 0.6), drop(2, 9, 0.5, 0.62)], SHAPE)).toHaveLength(2);
    // Loosening: a gap held at the nozzle lets go partway through the break.
    expect(streamSpots([drop(1, 9, 0, 0.45), drop(2, 9, 0.5, 0.47)], SHAPE)).toHaveLength(2);
    expect(streamSpots([drop(1, 9, 0, 0.45), drop(2, 9, 0.2, 0.47)], SHAPE).length).toBeGreaterThan(
      2,
    );
  });

  it("never joins two tanks' streams, or droplets pulled apart by a sweep", () => {
    expect(streamSpots([drop(1, 9, 0), drop(2, 8, 0.5)], SHAPE)).toHaveLength(2);
    expect(streamSpots([drop(1, 9, 0), drop(2, 9, 1)], SHAPE)).toHaveLength(2);
  });

  it('joins droplets in firing order whatever order they arrive in', () => {
    const spots = streamSpots([drop(3, 9, 1), drop(1, 9, 0), drop(2, 9, 0.5)], SHAPE);
    const xs = spots.map((spot) => spot.position.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });
});
