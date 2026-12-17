import { describe, expect, it } from 'vitest';
import { CLASH, clashStrength } from '../../src/render/vfx/effects';
import { meetingPoint, type Footprint } from '../../src/render/vfx/meetingPoint';
import { Vec2 } from '../../src/sim/core/Vec2';

const hull = (x: number, z: number, heading: number): Footprint => ({
  transform: { position: new Vec2(x, z), heading },
  def: { hull: { length: 2, width: 1 } },
});

describe('a ram (GDD §8, P62)', () => {
  it('nose to nose, sparks fly between the noses', () => {
    const point = meetingPoint(hull(0, 0, 0), hull(0, 2, Math.PI));
    expect(point.x).toBeCloseTo(0, 9);
    expect(point.z).toBeCloseTo(1, 9);
  });

  it('a nose into a side, they fly at that side', () => {
    const point = meetingPoint(hull(0, 0, 0), hull(0, 1.5, Math.PI / 2));
    expect(point.z).toBeCloseTo(1, 9);
  });

  it('a nudge shows nothing, and harder rams show more up to a limit', () => {
    expect(clashStrength(CLASH.from)).toBe(0);
    expect(clashStrength(100)).toBeGreaterThan(clashStrength(60));
    expect(clashStrength(10_000)).toBe(1);
  });
});
