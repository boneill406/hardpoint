import type { DrivingDef } from './AiDef';
import type { SpotDef } from './FiringSpots';

/** How a squad on foot fights (infantry plan): walk to a spot, stand and shoot, move on. Distances in u, times in s, angles in rad. */
export interface InfantryAiDef {
  readonly kind: 'infantry';
  readonly driving: DrivingDef;
  /** Where to stand. The cover bonus always counts, since soldiers never want to stand in the open. */
  readonly spots: SpotDef;
  /** Re-plans the path, and checks the spot still sees the target, this often (whole ticks). */
  readonly replanInterval: number;
  /** Fires no further than this. */
  readonly maxRange: number;
  /** Shoots from one spot this long, then moves to another. */
  readonly standTime: number;
  /** Moves on after this long without seeing the target. */
  readonly lostSightTime: number;
  readonly gun: {
    /** Fires once facing within this of the aim... */
    readonly tolerance: number;
    /** ...and keeps firing within this many times it. */
    readonly holdSlack: number;
    readonly aimLead: number;
    /** Half the width checked for its own side before firing: about the squad's front. */
    readonly allyCheckRadius: number;
  };
}
