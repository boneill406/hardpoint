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

/**
 * When a soldier with grenades throws one (P3, the sergeant). Ranges come
 * from the grenade's own arc. Distances in u, times in s.
 */
export interface GrenadeAiDef {
  /** A target that has stayed within `within` u of one place this long is parked: worth a grenade. */
  readonly parked: { readonly seconds: number; readonly within: number };
  /** A target out of sight is thrown at only if one of the squad saw it there this recently. */
  readonly sightedWithin: number;
  /** ...and only if the throw would land this near where it was (cover the arc can't clear stops it short). */
  readonly landsWithin: number;
  /** Never with a squadmate this near where it will land. */
  readonly friendRoom: number;
  /** Gives up winding up after this long: something stopped the throw. */
  readonly giveUp: number;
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
  /** Throws grenades at a tank that sits still or hides (the utility trigger); left out, he has none. */
  readonly grenade?: GrenadeAiDef;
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
