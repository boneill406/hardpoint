import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { SWARM_LAUNCHER } from '../../../../src/sim/defs/weapons';

// Walker spike swarm launcher: hold as long as you like, release fires the
// whole rack `interval` apart, then it reloads in one go.
// Test numbers: 4 rounds, 2 ticks apart, 60-tick reload.
const RACK: WeaponDef = {
  ...SWARM_LAUNCHER,
  limiters: [{ kind: 'volley', rounds: 4, interval: 2 / 60, reloadSeconds: 1 }],
};

/** Runs one tick per entry the way `Vehicle.fireWeapons` does; returns the ticks that fired. */
function fire(held: readonly boolean[], weapon = new Weapon(RACK)): number[] {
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
const up = (ticks: number): boolean[] => Array<boolean>(ticks).fill(false);

describe('VolleyLimiter', () => {
  it('holding fires nothing, however long', () => {
    expect(fire(hold(600))).toEqual([]);
  });

  it('letting go fires the whole rack, interval apart', () => {
    expect(fire([...hold(30), ...up(20)])).toEqual([30, 32, 34, 36]);
  });

  it('a tap fires the whole rack too', () => {
    expect(fire([true, ...up(20)])).toEqual([1, 3, 5, 7]);
  });

  it('reloads in one go: nothing until the reload is done, then a new hold and release fires again', () => {
    const weapon = new Weapon(RACK);
    // Rack empties on ticks 1, 3, 5, 7; the reload runs 60 ticks after that.
    expect(fire([true, ...up(8)], weapon)).toEqual([1, 3, 5, 7]);
    expect(fire([...hold(10), ...up(10)], weapon)).toEqual([]);
    expect(fire([...up(50), true, ...up(10)], weapon)).toEqual([51, 53, 55, 57]);
  });

  it('describes the rack: held while the trigger is down, then emptying, then reloading', () => {
    const weapon = new Weapon(RACK);
    weapon.update(TICK_SECONDS, true);
    expect(weapon.describe()).toContainEqual({
      kind: 'volley',
      phase: 'held',
      loaded: 4,
      rounds: 4,
      reload: 1,
    });
    fire(up(8), weapon);
    const status = weapon.describe().find((entry) => entry.kind === 'volley');
    expect(status).toMatchObject({ phase: 'reloading', loaded: 0 });
  });
});
