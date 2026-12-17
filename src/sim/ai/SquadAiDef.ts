import type { CornerDef } from './Corners';
import type { SpotDef } from './FiringSpots';

/** How one team of a squad keeps together (infantry plan). Distances in u, times in s. */
export interface SquadAiDef {
  /** Where the team as a whole fights from. `flank` keeps the two teams' angles on the target apart. */
  readonly spots: SpotDef;
  /** Picks ground with corners to fight round, if there is any; left out, any ground will do. */
  readonly corners?: CornerDef;
  /** Soldiers pick their own spots, up to this far from the team's. */
  readonly leash: number;
  /** Soldiers keep their spots this far apart. */
  readonly spacing: number;
  /** No soldier's spot is nearer the target than this. */
  readonly minRange: number;
  /** The team moves to another place after this long, once the other team covers it. */
  /** Each time it moves after holding its ground, it looks this much (u) nearer to you, down to `closest`. */
  readonly press?: { readonly step: number; readonly closest: number };
  readonly holdTime: number;
  /** ...or after this long with the target out of sight or range of the one it has. */
  readonly lostTime: number;
}
