import { describe, expect, it } from 'vitest';
import { clearOfCover, type CoverProbe } from '../../../src/render/views/infantry/clearOfCover';
import { Vec2 } from '../../../src/sim/core/Vec2';

/** A crate whose near face is the line x = 1. */
const CRATE_AT_ONE: CoverProbe = (from, to) => {
  if (to.x <= 1) return undefined;
  const t = (1 - from.x) / (to.x - from.x);
  return from.lerp(to, t);
};

describe('clearOfCover', () => {
  it('a man falling with his head into a crate is slid out of it', () => {
    const parts = [new Vec2(1.3, 0), new Vec2(0.4, 0.2), new Vec2(-0.5, 0)];
    const shift = clearOfCover(Vec2.ZERO, parts, CRATE_AT_ONE);
    for (const part of parts) {
      expect(part.add(shift).x).toBeLessThan(1);
    }
    expect(shift.x).toBeGreaterThan(-0.5);
  });

  it('with nothing in the way he lies where he falls', () => {
    const shift = clearOfCover(Vec2.ZERO, [new Vec2(0.8, 0.3)], CRATE_AT_ONE);
    expect(shift).toEqual(Vec2.ZERO);
  });
});
