import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { HEAVY_TANK_CANNON, HEAVY_TANK_MG, WEAPONS } from '../../../src/sim/defs/weapons';

function wholeTicks(seconds: number): boolean {
  const ticks = seconds / TICK_SECONDS;
  return Math.abs(ticks - Math.round(ticks)) < 1e-9;
}

// Invariants any tuning must keep (M3 plan D13), not the values themselves.
// Every registered weapon (and the heavy tank's, which the picker doesn't offer), so a new def is checked without editing this file.
describe.each([...Object.values(WEAPONS), HEAVY_TANK_CANNON, HEAVY_TANK_MG])(
  '$name def',
  (def: WeaponDef) => {
    it('has positive damage (a mine layer: its blast), speed and radius, and at least one limiter', () => {
      // A mine layer's damage is its blast; an EMP does none, but disables for a while; smoke lasts;
      // a sentry's is its own gun's; a barricade does none, but stands for a while.
      const damage =
        def.sentry !== undefined
          ? (def.sentry.vehicle.loadout.gun?.damage ?? 0)
          : def.barricade !== undefined
            ? def.barricade.health
            : def.smoke !== undefined
              ? def.smoke.seconds
              : def.emp !== undefined
                ? def.emp.seconds
                : def.deploy === undefined
                  ? def.damage
                  : (def.splash?.damage ?? 0);
      expect(damage).toBeGreaterThan(0);
      expect(def.projectile.speed).toBeGreaterThan(0);
      expect(def.projectile.radius).toBeGreaterThan(0);
      expect(def.limiters.length).toBeGreaterThan(0);
    });

    it('a hitscan shot crosses its range in the tick it fires', () => {
      if (def.projectile.hitscan === true) {
        expect(def.projectile.lifetime).toBeLessThanOrEqual(1 / 60 + 1e-9);
      }
    });

    it('pierces a whole number of things, losing damage each time', () => {
      if (def.pierce !== undefined) {
        expect(Number.isInteger(def.pierce.count) && def.pierce.count > 0).toBe(true);
        expect(def.pierce.falloff).toBeGreaterThan(0);
        expect(def.pierce.falloff).toBeLessThanOrEqual(1);
      }
    });

    it('times every limiter in whole 60 Hz ticks (even cadence, exact lockouts)', () => {
      for (const limiter of def.limiters) {
        if (limiter.kind === 'reload' || limiter.kind === 'windup') {
          expect(wholeTicks(limiter.seconds), `${def.name} ${limiter.kind}`).toBe(true);
        } else if (limiter.kind === 'semi') {
          // No timings.
        } else if (limiter.kind === 'spin') {
          // Rates in between whole ticks average out (the limiter carries the fraction); spin times are free.
          expect(limiter.maxRate).toBeGreaterThan(limiter.minRate);
          expect(limiter.maxRate).toBeLessThanOrEqual(60); // at most one round per tick
        } else if (limiter.kind === 'magazine') {
          expect(wholeTicks(limiter.interval), `${def.name} interval`).toBe(true);
          expect(wholeTicks(limiter.reloadSeconds), `${def.name} reload`).toBe(true);
          expect(Number.isInteger(limiter.rounds)).toBe(true);
        } else if (limiter.kind === 'charge') {
          const { reloadSeconds, chargePerRound, volleyInterval, gap } = limiter;
          for (const seconds of [reloadSeconds, chargePerRound, volleyInterval, gap]) {
            expect(wholeTicks(seconds), `${def.name} charge`).toBe(true);
          }
          expect(Number.isInteger(limiter.magazine)).toBe(true);
        } else if (limiter.kind === 'release') {
          const { chargeSeconds, maxHold, rechargeSeconds } = limiter;
          for (const seconds of [chargeSeconds, maxHold, rechargeSeconds]) {
            expect(wholeTicks(seconds), `${def.name} release`).toBe(true);
          }
        } else if (limiter.kind === 'prime') {
          expect(wholeTicks(limiter.seconds), `${def.name} prime`).toBe(true);
        } else if (limiter.kind === 'reactor') {
          const { drawPerSecond = 0, drawPerShot = 0 } = limiter;
          expect(drawPerSecond + drawPerShot, `${def.name} draw`).toBeGreaterThan(0);
          expect(drawPerSecond).toBeGreaterThanOrEqual(0);
          expect(drawPerShot).toBeGreaterThanOrEqual(0);
        } else if (limiter.kind === 'volley') {
          expect(wholeTicks(limiter.interval), `${def.name} interval`).toBe(true);
          expect(wholeTicks(limiter.reloadSeconds), `${def.name} reload`).toBe(true);
          expect(Number.isInteger(limiter.rounds)).toBe(true);
        } else if (limiter.kind === 'stock') {
          expect(Number.isInteger(limiter.charges)).toBe(true);
          expect(limiter.charges).toBeGreaterThan(0);
          expect(wholeTicks(limiter.rechargeSeconds), `${def.name} recharge`).toBe(true);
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
