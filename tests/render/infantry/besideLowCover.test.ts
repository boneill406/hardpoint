import { describe, expect, it } from 'vitest';
import { besideLowCover } from '../../../src/render/views/infantry/besideLowCover';
import { Prop, type PropKind } from '../../../src/sim/arena/Prop';
import { Vec2 } from '../../../src/sim/core/Vec2';

const box = (kind: PropKind): Prop =>
  new Prop({ position: Vec2.ZERO, heading: 0 }, kind, { width: 2, depth: 2 }, false);

describe('besideLowCover', () => {
  it('is true right behind a crate, and not a few steps off', () => {
    expect(besideLowCover(new Vec2(0, 1.5), [box('crate')])).toBe(true);
    expect(besideLowCover(new Vec2(0, 3), [box('crate')])).toBe(false);
  });

  it('leaves him standing behind a pillar, which hides all of him', () => {
    expect(besideLowCover(new Vec2(0, 1.5), [box('pillar')])).toBe(false);
  });
});
