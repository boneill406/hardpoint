import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import type { WeaponDef } from '../../../../src/sim/combat/WeaponDef';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { SWARM_LAUNCHER } from '../../../../src/sim/defs/weapons';

// Walker spike swarm launcher: hold as long as you like, release fires every
// loaded round `interval` apart; each round reloads on its own, like the pod's.
// Test numbers: 4 rounds, 2 ticks apart, 60-tick reload per round.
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

  it('each round reloads on its own: released mid-reload, it fires the rounds back so far', () => {
    // Rounds fired on ticks 1, 3, 5, 7 are back on 61, 63, 65, 67. Holding from 30
    // does nothing while the rack is empty; let go on 64, it fires the two back by then.
    const held = [true, ...up(29), ...hold(34), ...up(10)];
    expect(fire(held)).toEqual([1, 3, 5, 7, 64, 66]);
  });

  it('describes the rack: fixed places, each round refilling on its own', () => {
    const weapon = new Weapon(RACK);
    weapon.update(TICK_SECONDS, true);
    expect(weapon.describe()).toContainEqual({
      kind: 'volley',
      phase: 'held',
      loaded: 4,
      rounds: [1, 1, 1, 1],
    });
    fire(up(8), weapon);
    const status = weapon.describe().find((entry) => entry.kind === 'volley');
    if (status?.kind !== 'volley') throw new Error('no rack');
    expect(status.loaded).toBe(0);
    // Fired 2 ticks apart: the first round is furthest into its reload.
    const [first = 0, second = 0, third = 0, fourth = 0] = status.rounds;
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(third);
    expect(third).toBeGreaterThan(fourth);
  });
});
