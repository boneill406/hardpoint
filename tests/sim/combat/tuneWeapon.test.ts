import { describe, expect, it } from 'vitest';
import { tuneWeapon } from '../../../src/sim/combat/tuneWeapon';
import { degToRad } from '../../../src/sim/core/angles';
import { HEAVY_CANNON, LIGHT_CANNON, MACHINE_GUN } from '../../../src/sim/defs/weapons';

describe('tuneWeapon', () => {
  it('with nothing to change gives the same weapon', () => {
    for (const weapon of [LIGHT_CANNON, HEAVY_CANNON, MACHINE_GUN]) {
      expect(tuneWeapon(weapon, {})).toEqual(weapon);
    }
  });

  it('scales damage, shot speed and reload, and adds spread', () => {
    const tuned = tuneWeapon(LIGHT_CANNON, {
      damage: 0.5,
      shotSpeed: 0.5,
      reload: 2,
      addSpread: degToRad(3),
    });
    expect(tuned.damage).toBe(12.5);
    expect(tuned.projectile).toEqual({ ...LIGHT_CANNON.projectile, speed: 40 });
    expect(tuned.spread).toBeCloseTo(degToRad(3), 9);
    expect(tuned.limiters).toEqual([{ kind: 'reload', seconds: 1.8 }]);
  });

  it('can make a weapon better: an upgraded machine gun fires longer and cools sooner', () => {
    const { limiters } = tuneWeapon(MACHINE_GUN, { heat: { capacity: 1.5, cooling: 2 } });
    expect(limiters).toContainEqual({
      kind: 'heat',
      roundsToOverheat: 45,
      coolPerSecond: 0.5,
      rearmAt: 0.3,
    });
  });

  it('keeps times on whole ticks and at least one tick and one round', () => {
    const { limiters } = tuneWeapon(MACHINE_GUN, { reload: 0.01, heat: { capacity: 0.001 } });
    expect(limiters[0]).toEqual({ kind: 'reload', seconds: 1 / 60 });
    expect(limiters[1]).toMatchObject({ roundsToOverheat: 1 });
    expect(tuneWeapon(LIGHT_CANNON, { reload: 1.01 }).limiters[0]).toEqual({
      kind: 'reload',
      seconds: 55 / 60,
    });
  });

  it('adds a warning after the other limiters, and can take the shove away', () => {
    const tuned = tuneWeapon(HEAVY_CANNON, { warning: { seconds: 1 }, noKnockback: true });
    expect(tuned.limiters.at(-1)).toEqual({ kind: 'windup', seconds: 1 });
    expect(tuned.knockback).toBeUndefined();
    expect(HEAVY_CANNON.knockback).toBeDefined();
  });
});
