import { describe, expect, it } from 'vitest';
import { blastOf, type Blast } from '../../../src/render/views/infantry/deathOf';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';

const hit = (extra: Partial<SimEvents['Hit']>): SimEvents['Hit'] => ({
  target: 5,
  attacker: 1,
  weapon: 'Mortar',
  face: 'front',
  damage: 30,
  healthLeft: 0,
  destroyed: true,
  point: new Vec2(2, 0),
  splash: true,
  ...extra,
});

describe('which blast killed a soldier (ragdoll plan R2)', () => {
  const recent: Blast[] = [
    { center: new Vec2(0, 0), radius: 2.5, weapon: 'Mortar' },
    { center: new Vec2(10, 0), radius: 2.5, weapon: 'Mortar' },
    { center: new Vec2(1, 0), radius: 3, weapon: 'Shoulder rocket' },
  ];

  it('the newest blast of the same weapon that reached where it struck him', () => {
    expect(blastOf(hit({}), recent)).toEqual({ center: new Vec2(0, 0), radius: 2.5 });
    expect(blastOf(hit({ point: new Vec2(11, 0) }), recent)?.center).toEqual(new Vec2(10, 0));
    expect(blastOf(hit({ weapon: 'Shoulder rocket' }), recent)?.radius).toBe(3);
  });

  it('none for a direct hit, or a blast too far away', () => {
    expect(blastOf(hit({ splash: undefined }), recent)).toBeUndefined();
    expect(blastOf(hit({ point: new Vec2(5, 0) }), recent)).toBeUndefined();
  });
});
