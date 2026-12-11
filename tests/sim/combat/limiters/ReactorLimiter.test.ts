import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { DEFAULT_REACTOR } from '../../../../src/sim/defs/reactor';
import { LASER } from '../../../../src/sim/defs/weapons';
import { Reactor } from '../../../../src/sim/vehicles/Reactor';

/** The laser without its charge-up, so it fires on the first tick. */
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

  it('an energy weapon needs a reactor', () => {
    expect(() => new Weapon(DRAW_ONLY)).toThrow(/reactor/);
  });
});
