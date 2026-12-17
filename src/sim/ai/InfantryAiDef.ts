import type { DrivingDef, HideDef } from './AiDef';
import type { SquadAiDef } from './SquadAiDef';

/** How a soldier on foot fights (infantry plan). Distances in u, times in s, angles in rad. */
export interface InfantryAiDef {
  readonly kind: 'infantry';
  /** His squad's habits; the leader's count for all. */
  readonly squad: SquadAiDef;
  readonly driving: DrivingDef;
  /** Fires no further than this. */
  readonly maxRange: number;
  /** Shoots from one spot this long, give or take a fifth, then ducks or moves. */
  readonly shootTime: number;
  /** Ducks as soon as he has fired, until he is loaded again (a rocket). */
  readonly duckToReload: boolean;
  /** Shoots while walking (a flamethrower); others stop first. */
  readonly fireOnMove: boolean;
  /** Where he ducks, and for how long. */
  readonly hide: HideDef;
  /** Jumps aside when a hostile vehicle comes at him within this (u). */
  readonly dodgeWithin: number;
  readonly gun: {
    /** Fires once facing within this of the aim... */
    readonly tolerance: number;
    /** ...and keeps firing within this many times it. */
    readonly holdSlack: number;
    readonly aimLead: number;
  };
}
