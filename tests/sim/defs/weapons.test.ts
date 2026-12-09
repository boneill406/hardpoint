import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import {
  CANNON,
  HEAVY_MG,
  INSURGENT_CANNON,
  MACHINE_GUN,
  MISSILE_POD,
} from '../../../src/sim/defs/weapons';

function wholeTicks(seconds: number): boolean {
  const ticks = seconds / TICK_SECONDS;
  return Math.abs(ticks - Math.round(ticks)) < 1e-9;
}

// Invariants any tuning must keep (M3 plan D13), not the values themselves.
describe.each([CANNON, MACHINE_GUN, INSURGENT_CANNON, HEAVY_MG, MISSILE_POD])(
  '$name def',
  (def: WeaponDef) => {
    it('has positive damage, speed and radius, and at least one limiter', () => {
      expect(def.damage).toBeGreaterThan(0);
      expect(def.projectile.speed).toBeGreaterThan(0);
      expect(def.projectile.radius).toBeGreaterThan(0);
      expect(def.limiters.length).toBeGreaterThan(0);
    });

    it('times every limiter in whole 60 Hz ticks (even cadence, exact lockouts)', () => {
      for (const limiter of def.limiters) {
        if (limiter.kind === 'reload' || limiter.kind === 'windup') {
          expect(wholeTicks(limiter.seconds), `${def.name} ${limiter.kind}`).toBe(true);
        } else if (limiter.kind === 'charge') {
          const { cooldown, chargeTime, salvoInterval, salvoCooldown } = limiter;
          for (const seconds of [cooldown, chargeTime, salvoInterval, salvoCooldown]) {
            expect(wholeTicks(seconds), `${def.name} charge`).toBe(true);
          }
          expect(Number.isInteger(limiter.salvoRounds)).toBe(true);
        } else {
          expect(Number.isInteger(limiter.roundsToOverheat)).toBe(true);
          expect(wholeTicks(1 / limiter.coolPerSecond), `${def.name} full cool`).toBe(true);
          expect(
            wholeTicks((1 - limiter.rearmAt) / limiter.coolPerSecond),
            `${def.name} lockout`,
          ).toBe(true);
        }
      }
    });
  },
);
