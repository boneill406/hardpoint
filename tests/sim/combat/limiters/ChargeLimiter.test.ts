import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { ChargeLimiterDef, WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { MISSILE_POD } from '../../../../src/sim/defs/weapons';

// Walker spike missile pod (Brendan): tap = one missile on release, then a
// short cooldown; hold = charge, and a full charge fires a salvo by itself.
// Round test numbers: 30-tick cooldown, 60-tick charge, 3 rounds 5 ticks
// apart, 120-tick salvo cooldown.
const CHARGE: ChargeLimiterDef = {
  kind: 'charge',
  cooldown: 0.5,
  chargeTime: 1,
  salvoRounds: 3,
  salvoInterval: 5 / 60,
  salvoCooldown: 2,
};
const POD: WeaponDef = { ...MISSILE_POD, limiters: [CHARGE] };

/** Runs one tick per entry of `held` the way `Vehicle.fireWeapons` does; returns the ticks that fired. */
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

describe('ChargeLimiter', () => {
  it('a tap fires one shot when the trigger is let go, not when pressed', () => {
    expect(fire([...hold(3), ...release(10)])).toEqual([3]);
  });

  it('holding never fires by itself before the charge is full', () => {
    expect(fire(hold(59))).toEqual([]);
  });

  it('a full charge fires the salvo by itself, one round every interval, trigger held or not', () => {
    expect(fire(hold(100))).toEqual([59, 64, 69]);
    expect(fire([...hold(60), ...release(40)])).toEqual([59, 64, 69]);
  });

  it('after a tapped shot, the next tap waits out the short cooldown', () => {
    const taps = [...hold(2), ...release(1), ...hold(2), ...release(40), ...hold(2), ...release(5)];
    // First tap fires on release (tick 2); the second press lands mid-cooldown and does nothing;
    // the third (tick 45, cooldown over at 32) fires on its release at tick 47.
    expect(fire(taps)).toEqual([2, 47]);
  });

  it('after a salvo, the long cooldown runs before anything can charge again', () => {
    // Salvo ends at tick 69; 120 ticks of cooldown, then a fresh 60-tick charge.
    const fired = fire(hold(69 + 120 + 61));
    expect(fired).toEqual([59, 64, 69, 249]);
  });

  it('reports charge progress, then firing, then cooldown, for the HUD', () => {
    const weapon = new Weapon(POD);
    fire(hold(30), weapon);
    const charging = weapon.describe()[0];
    expect(charging).toMatchObject({ kind: 'charge', phase: 'charging' });
    expect(charging?.kind === 'charge' ? charging.progress : 0).toBeCloseTo(0.5, 9);
    fire(hold(30), weapon);
    expect(weapon.describe()[0]).toMatchObject({ kind: 'charge', phase: 'firing' });
    fire(release(10), weapon);
    expect(weapon.describe()[0]).toMatchObject({ kind: 'charge', phase: 'cooldown' });
  });
});
