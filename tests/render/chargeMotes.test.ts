import { describe, expect, it } from 'vitest';
import { CHARGE_MOTES, chargeMotes } from '../../src/render/vfx/chargeMotes';
import { Vec2 } from '../../src/sim/core/Vec2';

const MUZZLE = new Vec2(3, -2);

function distances(progress: number): number[] {
  return chargeMotes(MUZZLE, 0.8, progress).map((spot) => spot.position.distanceTo(MUZZLE));
}

describe('chargeMotes: the laser charging (P57)', () => {
  it('nothing before the charge starts, sparks on their way during it', () => {
    expect(distances(0)).toEqual([]);
    expect(distances(0.5).length).toBeGreaterThan(CHARGE_MOTES.count / 2);
  });

  it('sparks stay within the ring and only ever move inward', () => {
    let last: number | undefined;
    for (let progress = 0.02; progress < CHARGE_MOTES.share; progress += 0.02) {
      const [first] = distances(progress); // the first to leave
      expect(first).toBeLessThan(last ?? CHARGE_MOTES.radius);
      last = first;
    }
  });

  it('the last spark arrives as the beam fires', () => {
    expect(distances(1)).toHaveLength(1);
    expect(distances(1)[0]).toBeCloseTo(0, 9);
  });
});
