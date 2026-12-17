import type { SpotDef } from './FiringSpots';

/** How a squad keeps together (infantry plan). Distances in u, times in s. */
export interface SquadAiDef {
  /** Where the squad as a whole fights from. */
  readonly spots: SpotDef;
  /** Soldiers pick their own spots, up to this far from the squad's. */
  readonly leash: number;
  /** Soldiers keep their spots this far apart. */
  readonly spacing: number;
  /** No soldier's spot is nearer the target than this. */
  readonly minRange: number;
  /** The squad moves to another place after this long. */
  readonly holdTime: number;
  /** ...or after this long with the target out of sight or range of the one it has. */
  readonly lostTime: number;
}
