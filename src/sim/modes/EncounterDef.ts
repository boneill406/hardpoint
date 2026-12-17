import type { EnemyDef, SpawnGroupDef } from './WaveDef';

/** Enemies that may arrive together in a generated fight. */
export type SquadDef = Pick<SpawnGroupDef, 'enemies' | 'from'>;

/** What generated fights are made of, and the rules that keep them readable (P63). */
export interface EncounterDef {
  /** Squads to draw from; list one twice to see it more often. */
  readonly squads: readonly SquadDef[];
  /** Squads in a fight, fewest and most. */
  readonly groups: readonly [number, number];
  /** Whole seconds from one squad to the next, shortest and longest. */
  readonly gap: readonly [number, number];
  readonly mostEnemies: number;
  /** The most squads of soldiers in a fight: many small figures are hard to keep track of, and to draw. */
  readonly mostOnFoot: number;
  /** The most of one kind in a fight; kinds not listed are only bound by `mostEnemies`. */
  readonly mostOf: readonly { readonly enemy: EnemyDef; readonly count: number }[];
  /** How far from its target a fight's score may be: a share of the target, or `leeway` if that is more. */
  readonly tolerance: number;
  readonly leeway: number;
  /** Fights drawn before settling for the closest. */
  readonly tries: number;
}
