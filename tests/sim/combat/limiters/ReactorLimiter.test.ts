import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { DEFAULT_REACTOR } from '../../../../src/sim/defs/reactor';
import { LASER, PLASMA_CASTER } from '../../../../src/sim/defs/weapons';
import { Reactor } from '../../../../src/sim/vehicles/Reactor';

/** The laser without its charge-up, so it fires on the first tick. */
/** Quick enough to run a full reactor short: 30 a bolt, two a second. */
const QUICK_PLASMA: WeaponDef = {
  ...PLASMA_CASTER,
  limiters: [
    { kind: 'reload', seconds: 0.5 },
    { kind: 'reactor', drawPerShot: 30 },
  ],
};
const DRAW_ONLY: WeaponDef = { ...LASER, limiters: [{ kind: 'reactor', drawPerSecond: 25 }] };

describe('ReactorLimiter', () => {
  it('fires while the reactor has energy, drawing 25/s × the tick each time', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    const laser = new Weapon(DRAW_ONLY, reactor);
    laser.update(TICK_SECONDS, true);
    expect(laser.tryFire()).toBe(true);
    expect(reactor.energy).toBeCloseTo(100 - 25 * TICK_SECONDS, 9);
  });

  it('two energy weapons share one reactor', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    const lasers = [new Weapon(DRAW_ONLY, reactor), new Weapon(DRAW_ONLY, reactor)];
    for (const laser of lasers) {
      laser.update(TICK_SECONDS, true);
      laser.tryFire();
    }
    expect(reactor.energy).toBeCloseTo(100 - 2 * 25 * TICK_SECONDS, 9);
  });

  it('a locked reactor stops it', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    reactor.draw(100);
    const laser = new Weapon(DRAW_ONLY, reactor);
    laser.update(TICK_SECONDS, true);
    expect(laser.tryFire()).toBe(false);
    expect(laser.describe()).toContainEqual({
      kind: 'reactor',
      energy: 0,
      locked: true,
      rearmAt: 0.3,
    });
  });

  it('a caster taking 30 a bolt fires 3 from a full reactor, then it waits for a refill', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    const caster = new Weapon(QUICK_PLASMA, reactor);
    const fired: number[] = [];
    // 2 s held: bolts 0.5 s apart until there isn't a whole one left.
    for (let tick = 0; tick < 120; tick++) {
      reactor.update(TICK_SECONDS);
      caster.update(TICK_SECONDS, true);
      if (caster.tryFire()) fired.push(tick);
    }
    expect(fired).toEqual([0, 30, 60]);
    expect(reactor.locked).toBe(false);
  });

  it('a plasma bolt needs its whole 30 there: at 15 it waits, and the reactor does not lock', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    reactor.draw(85);
    const caster = new Weapon(QUICK_PLASMA, reactor);
    caster.update(TICK_SECONDS, true);
    expect(caster.tryFire()).toBe(false);
    expect(reactor.locked).toBe(false);
    expect(reactor.energy).toBeCloseTo(15, 9);
  });

  it('a laser and a plasma caster drain the same reactor', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    const laser = new Weapon(DRAW_ONLY, reactor);
    const caster = new Weapon(QUICK_PLASMA, reactor);
    for (const weapon of [laser, caster]) {
      weapon.update(TICK_SECONDS, true);
      expect(weapon.tryFire()).toBe(true);
    }
    expect(reactor.energy).toBeCloseTo(100 - 25 * TICK_SECONDS - 30, 9);
  });

  it('an energy weapon needs a reactor', () => {
    expect(() => new Weapon(DRAW_ONLY)).toThrow(/reactor/);
  });
});
