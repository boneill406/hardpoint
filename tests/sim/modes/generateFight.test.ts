import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/sim/core/Rng';
import { HEAVY } from '../../../src/sim/defs/enemies';
import { ROOM_ENCOUNTERS, ROOM_FLOOR } from '../../../src/sim/defs/rooms';
import { fightScore } from '../../../src/sim/modes/fightScore';
import { generateFight, mixOf } from '../../../src/sim/modes/generateFight';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const { first, last } = ROOM_FLOOR.difficulty;
const TARGETS = [first, 20, 33, 45, 58, last];

describe('generateFight (P63)', () => {
  it('scores close to its target at every difficulty a floor asks for', () => {
    for (const target of TARGETS) {
      for (const seed of SEEDS) {
        const { lineup, score } = generateFight(new Rng(seed), ROOM_ENCOUNTERS, target);
        expect(score).toBe(fightScore(lineup));
        const near = Math.max(ROOM_ENCOUNTERS.leeway, ROOM_ENCOUNTERS.tolerance * target);
        expect(Math.abs(score - target)).toBeLessThanOrEqual(near);
      }
    }
  });

  it('keeps to the rules: not too many enemies or men on foot, one heavy at most', () => {
    for (const seed of SEEDS) {
      const { lineup } = generateFight(new Rng(seed), ROOM_ENCOUNTERS, last);
      const enemies = lineup.flatMap((group) => group.enemies);
      expect(enemies.length).toBeLessThanOrEqual(ROOM_ENCOUNTERS.mostEnemies);
      const onFoot = enemies.filter((enemy) => enemy.followers !== undefined);
      expect(onFoot.length).toBeLessThanOrEqual(ROOM_ENCOUNTERS.mostOnFoot);
      expect(enemies.filter((enemy) => enemy === HEAVY).length).toBeLessThanOrEqual(1);
    }
  });

  it('varies from seed to seed, and the same seed gives the same fight', () => {
    const at = (seed: number): string =>
      mixOf(generateFight(new Rng(seed), ROOM_ENCOUNTERS, last).lineup);
    expect(new Set(SEEDS.map(at)).size).toBeGreaterThan(5);
    expect(generateFight(new Rng(9), ROOM_ENCOUNTERS, last)).toEqual(
      generateFight(new Rng(9), ROOM_ENCOUNTERS, last),
    );
  });

  it('avoids a mix already seen', () => {
    const seen = new Set(['Nothing like it']);
    const before = mixOf(generateFight(new Rng(4), ROOM_ENCOUNTERS, last, seen).lineup);
    seen.add(before);
    expect(mixOf(generateFight(new Rng(4), ROOM_ENCOUNTERS, last, seen).lineup)).not.toBe(before);
  });

  it('out of reach, it settles for the closest it drew', () => {
    const { score } = generateFight(new Rng(1), ROOM_ENCOUNTERS, 1000);
    expect(score).toBeGreaterThan(last);
  });
});
