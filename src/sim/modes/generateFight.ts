import type { Rng } from '../core/Rng';
import type { EncounterDef } from './EncounterDef';
import { fightScore } from './fightScore';
import type { LineupDef, SpawnGroupDef } from './WaveDef';

/** A generated fight and how hard it scores. */
export interface Fight {
  readonly lineup: LineupDef;
  readonly score: number;
}

/**
 * A random fight scoring about `target` (P63): draws fights that keep to the
 * rules until one is close enough and has a mix of enemies not in `seen`; if
 * none turns up, the closest drawn, a fresh mix if there was one.
 */
export function generateFight(
  rng: Rng,
  def: EncounterDef,
  target: number,
  seen: ReadonlySet<string> = new Set(),
  /** How a lineup is scored: as its groups arrive, or (rooms whose enemies stand in them) all at once. */
  scoreOf: (lineup: LineupDef) => number = fightScore,
): Fight {
  const near = Math.max(def.leeway, def.tolerance * target);
  let best: { readonly fight: Fight; readonly off: number } | undefined;
  for (let i = 0; i < def.tries; i++) {
    const lineup = drawLineup(rng, def);
    if (!followsRules(lineup, def)) {
      continue;
    }
    const score = scoreOf(lineup);
    const miss = Math.abs(score - target);
    const repeated = seen.has(mixOf(lineup));
    if (miss <= near && !repeated) {
      return { lineup, score };
    }
    // A mix seen before only wins if everything fresh is further off than that.
    const off = miss + (repeated ? near : 0);
    if (best === undefined || off < best.off) {
      best = { fight: { lineup, score }, off };
    }
  }
  if (best === undefined) {
    throw new RangeError('No fight keeps to the encounter rules');
  }
  return best.fight;
}

/** Which enemies a fight has and how many of each, whatever the order: two fights with the same mix feel alike. */
export function mixOf(lineup: LineupDef): string {
  return lineup
    .flatMap(({ enemies }) => enemies.map(({ vehicle }) => vehicle.name))
    .sort()
    .join(' + ');
}

function drawLineup(rng: Rng, def: EncounterDef): LineupDef {
  const groups: SpawnGroupDef[] = [];
  let at = 0;
  for (let left = rng.int(...def.groups); left > 0; left--) {
    groups.push({ at, ...rng.pick(def.squads) });
    at += rng.int(...def.gap);
  }
  return groups;
}

function followsRules(lineup: LineupDef, def: EncounterDef): boolean {
  const enemies = lineup.flatMap((group) => group.enemies);
  return (
    enemies.length <= def.mostEnemies &&
    enemies.filter(({ followers }) => followers !== undefined).length <= def.mostOnFoot &&
    def.mostOf.every(
      ({ enemy, count }) => enemies.filter((other) => other === enemy).length <= count,
    )
  );
}
