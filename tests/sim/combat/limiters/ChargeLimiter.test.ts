import { describe, expect, it } from 'vitest';
import type { ChargeStatus } from '../../../../src/sim/combat/limiters/FireLimiter';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { ChargeLimiterDef, WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { MISSILE_POD } from '../../../../src/sim/defs/weapons';

// Walker spike missile pod (Brendan): six rounds reloading independently; a
// held trigger adds rounds to a volley (half the charge = half the magazine),
// release fires them, a full charge fires by itself, a tap fires one.
// Test numbers: 6 rounds, 120-tick reload, 30 ticks per round, 5 ticks
// between a volley's rounds, 15-tick gap after a volley.
const CHARGE: ChargeLimiterDef = {
  kind: 'charge',
  magazine: 6,
  reloadSeconds: 2,
  chargePerRound: 0.5,
  volleyInterval: 5 / 60,
  gap: 0.25,
};
const POD: WeaponDef = { ...MISSILE_POD, limiters: [CHARGE] };

/** Runs one tick per entry the way `Vehicle.fireWeapons` does; returns the ticks that fired. */
function fire(held: readonly boolean[], weapon = new Weapon(POD)): number[] {
  const fired: number[] = [];
  held.forEach((trigger, tick) => {
    weapon.update(TICK_SECONDS, trigger);
    if ((trigger || weapon.firesUnheld()) && weapon.tryFire()) {
      fired.push(tick);
    }
  });
  return fired;
}

const hold = (ticks: number): boolean[] => Array<boolean>(ticks).fill(true);
const release = (ticks: number): boolean[] => Array<boolean>(ticks).fill(false);

function status(weapon: Weapon): ChargeStatus {
  const found = weapon.describe()[0];
  if (found?.kind !== 'charge') {
    throw new Error('expected a charge status');
  }
  return found;
}

describe('ChargeLimiter', () => {
  it('a tap fires one missile when the trigger is let go, not when pressed', () => {
    expect(fire([...hold(3), ...release(10)])).toEqual([3]);
  });

  it('holding never fires by itself before the charge is full', () => {
    expect(fire(hold(179))).toEqual([]);
  });

  it('half the charge fires half the magazine on release, a volley interval apart', () => {
    // Charging starts on the first held tick (held 0); 90 more ticks = 1.5 s = 3 rounds.
    expect(fire([...hold(91), ...release(30)])).toEqual([91, 96, 101]);
  });

  it('a full charge fires the whole magazine by itself, trigger still held', () => {
    expect(fire(hold(210))).toEqual([180, 185, 190, 195, 200, 205]);
  });

  it('each fired round reloads on its own timer', () => {
    const weapon = new Weapon(POD);
    fire([...hold(3), ...release(30)], weapon); // one round, fired at tick 3
    fire([...hold(3), ...release(30)], weapon); // another, 33 ticks later
    const rounds = [...status(weapon).rounds].sort();
    expect(rounds[0]).toBeCloseTo(29 / 120, 9);
    expect(rounds[1]).toBeCloseTo(62 / 120, 9);
    expect(rounds.slice(2)).toEqual([1, 1, 1, 1]);
  });

  it('a charge counts only loaded rounds, and carries on as rounds reload', () => {
    const weapon = new Weapon(POD);
    fire([...hold(151), ...release(30)], weapon); // 5 fired; 1 left loaded
    fire(hold(60), weapon);
    expect(status(weapon)).toMatchObject({ phase: 'charging', volley: 1 });
    // The five come back 120 ticks after they fired; the charge, held long enough, picks them up.
    fire(hold(100), weapon);
    expect(status(weapon).volley).toBeGreaterThan(1);
  });

  it('an empty pod can neither charge nor fire until a round is back', () => {
    const weapon = new Weapon(POD);
    fire(hold(206), weapon); // full volley out
    expect(fire([...hold(20), ...release(10)], weapon)).toEqual([]);
  });

  it('a volley is followed by a short gap before the next charge', () => {
    // A tap at tick 3 ends its volley; a press 5 ticks later (inside the 15-tick gap) does nothing.
    expect(fire([...hold(3), ...release(5), ...hold(3), ...release(20)])).toEqual([3]);
  });
});
