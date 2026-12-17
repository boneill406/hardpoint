import type { DrivingDef } from './AiDef';
import type { CornerDef } from './Corners';
import type { StealthDef } from './Exposure';
import type { SquadAiDef } from './SquadAiDef';

/** Fighting round a corner: hide, lean out just far enough, shoot, step back. Times in s. */
export interface PeekDef extends CornerDef {
  /** With no corner near his team's ground, he looks this far round himself (u). */
  readonly search: number;
  /** The longest dash (u) from one piece of cover to the next. */
  readonly dash: number;
  /** Out of sight this long between turns, give or take a fifth, and at least until loaded. */
  readonly restTime: number;
  /** With your gun on his corner he waits up to this much longer for you to look away. */
  readonly patience: number;
  /** After this many turns at one corner he looks for another, so you can't wait for him there. */
  readonly turns: number;
  /** The same at each corner on the way to his team's ground. */
  readonly turnsOnTheWay: number;
  /** How fast he leans out, 0 … 1 of his walk: slowly, gun up, a slice at a time. */
  readonly pace: number;
}

/** How a soldier on foot fights (infantry plan). Distances in u, times in s, angles in rad. */
export interface InfantryAiDef {
  readonly kind: 'infantry';
  /** His team's habits; those of its first soldier count for all. */
  readonly squad: SquadAiDef;
  readonly driving: DrivingDef;
  /** Fires no further than this. */
  readonly maxRange: number;
  /** Shoots from one spot this long, give or take a fifth, then hides or moves. */
  readonly shootTime: number;
  /** Under your gun this long, or as soon as he is hit, he ducks, covered or not. */
  readonly nerve: number;
  /** Hides as soon as he has fired, until he is loaded again (a rocket). */
  readonly duckToReload: boolean;
  /** Shoots while walking, if the target is in view; others stop first. */
  readonly fireOnMove: boolean;
  /** Fights round corners; left out, he comes straight at you. */
  readonly peek?: PeekDef;
  /** How far out of his way he goes to walk unseen and close to walls. */
  readonly stealth: StealthDef;
  /** Walks aside when a vehicle comes at him within this (u). */
  readonly dodgeWithin: number;
  readonly gun: {
    /** Fires once facing within this of the aim... */
    readonly tolerance: number;
    /** ...and keeps firing within this many times it. */
    readonly holdSlack: number;
    readonly aimLead: number;
    /** Fires for `on` s, then lets go for `off` (a weapon's warning comes on top). Left out: holds the trigger. */
    readonly burst?: { readonly on: number; readonly off: number };
  };
}
