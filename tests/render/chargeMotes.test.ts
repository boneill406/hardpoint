import { describe, expect, it } from 'vitest';
import { CHARGE_MOTES, chargeMotes } from '../../src/render/vfx/chargeMotes';
import { Vec2 } from '../../src/sim/core/Vec2';

const MUZZLE = new Vec2(3, -2);

function distances(progress: number, seed = 1): number[] {
  return chargeMotes(MUZZLE, 0.8, progress, seed).map((spot) => spot.position.distanceTo(MUZZLE));
}

describe('chargeMotes: the laser charging (P57, P62)', () => {
  it('nothing before the charge starts, then more and more sparks', () => {
    expect(distances(0)).toEqual([]);
    const counts = [0.2, 0.4, 0.6, 0.8, 1].map((progress) => distances(progress).length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts.at(-1)).toBe(CHARGE_MOTES.count);
  });

  it('sparks start within reach and end gathered at the emitter', () => {
    for (let progress = 0.05; progress < 1; progress += 0.05) {
      for (const distance of distances(progress)) {
        expect(distance).toBeLessThanOrEqual(CHARGE_MOTES.radius[1]);
      }
    }
    for (const distance of distances(1)) {
      expect(distance).toBeCloseTo(0, 9);
    }
  });

  it('a spark keeps to its own path during a charge, and another charge looks different', () => {
    expect(distances(0.5, 4)).toEqual(distances(0.5, 4));
    expect(distances(0.5, 4)).not.toEqual(distances(0.5, 5));
  });
});
