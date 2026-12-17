import { describe, expect, it } from 'vitest';
import { HEAVY, LIGHT, SCOUT_CAR } from '../../../src/sim/defs/enemies';
import { fightScore, floorDifficulty } from '../../../src/sim/modes/fightScore';
import type { EnemyDef, SpawnGroupDef } from '../../../src/sim/modes/WaveDef';

const group = (at: number, ...enemies: EnemyDef[]): SpawnGroupDef => ({
  at,
  enemies,
  from: 'one-gate',
});

describe('fightScore (P63)', () => {
  it('one enemy costs its damage for as long as it takes to beat', () => {
    const { secondsToBeat, damagePerSecond } = LIGHT.threat;
    expect(fightScore([group(0, LIGHT)])).toBeCloseTo(secondsToBeat * damagePerSecond, 9);
  });

  it('two at once cost more than twice one: the second shoots while you deal with the first', () => {
    const one = fightScore([group(0, LIGHT)]);
    expect(fightScore([group(0, LIGHT, LIGHT)])).toBeCloseTo(3 * one, 9);
  });

  it('time between arrivals makes the same enemies easier, until they no longer overlap', () => {
    const apart = (seconds: number): number => fightScore([group(0, HEAVY), group(seconds, LIGHT)]);
    expect(apart(6)).toBeLessThan(apart(3));
    expect(apart(20)).toBeCloseTo(fightScore([group(0, HEAVY)]) + fightScore([group(0, LIGHT)]), 9);
  });

  it('ranks the kinds: heavy, light tank, scout', () => {
    const [heavy, light, scout] = [HEAVY, LIGHT, SCOUT_CAR].map((enemy) =>
      fightScore([group(0, enemy)]),
    );
    expect(heavy).toBeGreaterThan(light ?? Infinity);
    expect(light).toBeGreaterThan(scout ?? Infinity);
  });

  it("a floor's difficulty is its rooms' added up", () => {
    const rooms = [0, 10, 25].map((difficulty) => ({ difficulty })) as never;
    expect(floorDifficulty({ rooms })).toBe(35);
  });
});
