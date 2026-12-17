import { FLAME_SQUAD, GUN_SQUAD, RIFLE_SQUAD, ROCKET_TEAM } from '../sim/defs/enemies';
import type { EnemyDef } from '../sim/modes/WaveDef';

/** The sandbox's squads on foot (`?squad=`, infantry plan). */
export const SQUADS = {
  rifles: RIFLE_SQUAD,
  rockets: ROCKET_TEAM,
  guns: GUN_SQUAD,
  flamers: FLAME_SQUAD,
} as const satisfies Readonly<Record<string, EnemyDef>>;

export type SquadKind = keyof typeof SQUADS;

export function isSquadKind(name: string): name is SquadKind {
  return Object.hasOwn(SQUADS, name);
}
