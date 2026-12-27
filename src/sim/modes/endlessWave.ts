import type { EncounterDef } from './EncounterDef';
import { fightScore } from './fightScore';
import type { LineupDef, WaveDef } from './WaveDef';

/** Each step past the listed waves allows this many more enemies, and a squad more every two. */
const MORE_ENEMIES_PER_WAVE = 1;

/** The average score of a wave's lineups: where generated waves start from. */
export function averageScore(wave: WaveDef): number {
  const scores = wave.lineups.map((lineup) => fightScore(lineup));
  return scores.reduce((sum, score) => sum + score, 0) / Math.max(1, scores.length);
}

/** The score endless wave `step` (1 = the first past the listed ones) aims at. */
export function endlessTarget(base: number, step: number, growth: number): number {
  return base * growth ** step;
}

/**
 * The encounter rules for endless wave `step`: the more waves, the more
 * enemies and groups allowed, and one more of each capped kind every three
 * waves, so the scores can keep climbing. `crowd` (co-op) scales the numbers.
 */
export function endlessEncounter(def: EncounterDef, step: number, crowd = 1): EncounterDef {
  return {
    ...def,
    groups: [def.groups[0], def.groups[1] + Math.floor(step / 2)],
    mostEnemies: Math.round((def.mostEnemies + MORE_ENEMIES_PER_WAVE * step) * crowd),
    mostOnFoot: def.mostOnFoot + Math.floor(step / 3),
    mostOf: def.mostOf.map((cap) => ({ ...cap, count: cap.count + Math.floor(step / 3) })),
  };
}

/**
 * A lineup with `factor` times the enemies (co-op: 1.5): the extra ones are
 * copies of the lineup's own, added to its groups in turn, so it keeps its
 * kinds and timing.
 */
export function crowded(lineup: LineupDef, factor: number): LineupDef {
  const total = lineup.reduce((sum, group) => sum + group.enemies.length, 0);
  let extra = Math.round(total * (factor - 1));
  const groups = lineup.map((group) => ({ ...group, enemies: [...group.enemies] }));
  for (let round = 0; extra > 0 && groups.length > 0; round++) {
    for (const group of groups) {
      const original = lineup[groups.indexOf(group)]?.enemies ?? [];
      const copy = original[round % Math.max(1, original.length)];
      if (extra > 0 && copy !== undefined) {
        group.enemies.push(copy);
        extra--;
      }
    }
  }
  // Two side by side fill a gate's slots; more go out of different gates.
  return groups.map((group) =>
    group.enemies.length > 2 && group.from === 'one-gate' ? { ...group, from: 'spread' } : group,
  );
}
