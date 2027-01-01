import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../src/sim/combat/Weapon';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import {
  HEAVY_TANK_CANNON,
  HEAVY_TANK_MG,
  LIGHT_TANK_CANNON,
  SCOUT_MG,
} from '../../../src/sim/defs/enemyWeapons';
import { HAND_FLAMER, SHOULDER_ROCKET } from '../../../src/sim/defs/infantry';
import { SOLDIER_WEAPONS } from '../../../src/sim/defs/playerSoldier';

/** What a gun comes to with its trigger held down for a minute. */
function summary(def: WeaponDef): Record<string, number> {
  const gun = new Weapon(def);
  let shots = 0;
  for (let tick = 0; tick < 60 * 60; tick++) {
    gun.update(TICK_SECONDS, true);
    if (gun.tryFire()) {
      shots++;
    }
  }
  return {
    damage: Number(def.damage.toFixed(2)),
    speed: Number(def.projectile.speed.toFixed(1)),
    spreadDegrees: Number(((def.spread * 180) / Math.PI).toFixed(2)),
    shotsPerMinute: shots,
  };
}

// The enemies' guns are the player's, tuned (P65). If this fails because you
// changed a weapon in weapons.ts, the enemies changed with it: either that is
// what you want (update the numbers here) or adjust the tuning in enemyWeapons.ts.
describe('what the enemies’ guns come to', () => {
  it('light tank cannon', () => {
    expect(summary(LIGHT_TANK_CANNON)).toEqual({
      damage: 12,
      speed: 70,
      spreadDegrees: 3,
      shotsPerMinute: 24,
    });
  });

  it('heavy tank cannon', () => {
    expect(summary(HEAVY_TANK_CANNON)).toEqual({
      damage: 30.25,
      speed: 70.4,
      spreadDegrees: 2,
      shotsPerMinute: 12,
    });
  });

  it('heavy tank machine gun', () => {
    expect(summary(HEAVY_TANK_MG)).toEqual({
      damage: 1,
      speed: 90,
      spreadDegrees: 2.5,
      shotsPerMinute: 300,
    });
  });

  it('scout machine gun', () => {
    expect(summary(SCOUT_MG)).toEqual({
      damage: 1,
      speed: 90,
      spreadDegrees: 2.5,
      shotsPerMinute: 340, // 20-round bursts since playtest E15 (252 with 12)
    });
  });

  it('a flamer soldier’s and your own hand flamer', () => {
    expect(HAND_FLAMER.damage).toBeCloseTo(4.2, 9);
    expect(HAND_FLAMER.burn).toEqual({ seconds: 1, perSecond: 3 });
    expect(SOLDIER_WEAPONS.flamer.damage).toBeCloseTo(21, 9);
  });

  it('a rocket soldier’s rocket', () => {
    expect(SHOULDER_ROCKET.damage).toBe(14);
    expect(SHOULDER_ROCKET.splash).toEqual({ radius: 1.2, damage: 6 });
  });

  it('enemy machine guns overheat, so their barrels glow when they have to stop', () => {
    for (const def of [HEAVY_TANK_MG, SCOUT_MG]) {
      expect(def.limiters.some((limiter) => limiter.kind === 'heat')).toBe(true);
    }
  });
});
