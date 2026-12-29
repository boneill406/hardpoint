import type { StealthDef } from './Exposure';

/**
 * How an AI-driven tank behaves, as plain data (M4 plan D17, CLAUDE.md rule
 * 8). A harder or more cautious enemy is a new `AiDef`, not new code. Values
 * live in `src/sim/defs/ai.ts`.
 */
export interface AiDef {
  readonly kind: 'tank';
  readonly driving: DrivingDef;
  readonly engage: EngageDef;
}

/** Choosing where to fight from and how to fight there (M4 plan D8–D10). */
export interface EngageDef {
  /** Firing spots are sampled on rings this far from the target (u). */
  readonly rings: readonly number[];
  /** Candidate spots per ring, evenly spaced. */
  readonly samplesPerRing: number;
  /** Re-plan the path (and re-check the spot) this often while advancing (s, whole ticks). */
  readonly replanInterval: number;
  /** While engaging, turn the hull until the target is within this of its nose (rad). */
  readonly hullTolerance: number;
  /** Fire only when the turret is within this of the aim (rad). */
  readonly turretTolerance: number;
  /**
   * Once the trigger is held (a windup running, M4-5), keep holding while the
   * aim stays within `turretTolerance × holdSlack`, so tracking a moving target
   * doesn't cancel the telegraphed shot.
   */
  readonly holdSlack: number;
  /**
   * Half-width (u) of the line checked for allies before and during a shot
   * (M4-6, plan D13): the shell's radius plus a margin for its spread cone.
   */
  readonly allyCheckRadius: number;
  /** Reposition after this long without line of sight (s). */
  readonly lostSightTime: number;
  /** Reposition after the turret has been off target and unable to turn for this long (s): its barrel is against something. */
  readonly gunBlockedTime: number;
  /**
   * With the target in sight and this close (u), stop and face it rather than
   * drive to a spot (M7-2b): a heavy turns too slowly to keep choosing new
   * ones while someone circles it. 0 = never.
   */
  readonly standWithin: number;
  /** The target counts as "behind" beyond this angle off the nose (rad)... */
  readonly behindAngle: number;
  /** ...when closer than this (u). */
  readonly behindDistance: number;
  /** Reposition if the target gets further than this (u). */
  readonly maxRange: number;
  /**
   * Aim and fire while still driving to a spot, once the target is in sight and
   * within `maxRange` (M7-2). Off: the turret looks along the path until it stops.
   */
  readonly fireOnMove: boolean;
  /** 0 = aim where the target is; 1 = full intercept of its current velocity (plan D9). */
  readonly aimLead: number;
  /** Spots within this of an ally (u) cost `allyPenalty` extra, so enemies spread out. */
  readonly allySpacing: number;
  readonly allyPenalty: number;
  /** When repositioning, spots with cover within this (u) cost `coverBonus` less. */
  readonly coverRadius: number;
  readonly coverBonus: number;
  /** A new spot when repositioning must be at least this far from where it is (u). */
  readonly minMove: number;
  readonly smoke: SmokeReactionDef;
  readonly hide: HideDef;
  /** How far out of its way it goes to stay unseen on the way to a spot; left out, it just comes. */
  readonly stealth?: StealthDef;
  readonly flank: FlankDef;
  readonly push: PushDef;
  /** Shoots away the cover its target hides behind; left out, it only drives round. */
  readonly breach?: BreachDef;
}

/** Shooting away cover (Brendan, 2026-12-29), on the way to a spot that sees the target. */
export interface BreachDef {
  /** Only once the target has been out of sight this long (s): not at every step behind a crate. */
  readonly after: number;
  /** Only cover this near the target (u): what it hides behind, not every crate between them. */
  readonly within: number;
}

/**
 * Shoot, then hide (M7-2b1b): after a shot it may pull back behind cover close
 * by while it reloads, then come out to shoot again.
 */
export interface HideDef {
  /** 0 … 1, rolled after each shot; below 1 so it isn't clockwork. 0 = never hides. */
  readonly chance: number;
  /** How far to look for a hidden spot, and the longest drive to one (u). */
  readonly searchRadius: number;
  readonly maxDrive: number;
  /** Half the width that must be out of sight (u): about its hull's. */
  readonly halfWidth: number;
  /** A hidden spot has cover within this (u), so it isn't just behind another tank... */
  readonly coverRadius: number;
  /** ...and is at least this far from the target (u). */
  readonly minFromTarget: number;
  /** Stay hidden at least this long once there (s)... */
  readonly lingerTime: number;
  /** ...and come out after this long in all, whatever happens (s): hiding must not drag a run out. */
  readonly maxTime: number;
}

/**
 * Going round (M7-2b1b): while an ally has the target pinned, spots near that
 * ally's direction cost up to `penalty` extra (u), falling to nothing at
 * `angle` (rad) round from it.
 */
export interface FlankDef {
  /** 0 = never flanks. */
  readonly penalty: number;
  readonly angle: number;
}

/** Driving straight at the target while fighting it (M7-2b1b). */
export interface PushDef {
  /** Keep coming until this close (u). 0 = stand still to fight. */
  readonly closeTo: number;
  /** Only with this much clear ground ahead of the nose (u). */
  readonly clearAhead: number;
}

/** What it does while smoke, and only smoke, hides its target (P69). It never drives into it. */
export interface SmokeReactionDef {
  /** Backs behind cover if any is close (found as `hide` says), silent; otherwise stands and keeps firing at where the target last was. */
  readonly hides: boolean;
  /** Its aim wanders up to this far either side of that place (u). */
  readonly scatter: number;
  /** Even hiding, it shoots back for this long after being hit (s). */
  readonly answerFor: number;
}

/** Following a path (M4 plan D4) and getting unstuck (D7). Distances in u, times in s, angles in rad. */
export interface DrivingDef {
  /** Steer toward the point this far ahead along the path. */
  readonly lookAhead: number;
  /** Turn input reaches full at this heading error. */
  readonly fullTurnAngle: number;
  /** Beyond this heading error, stop and turn in place. */
  readonly turnInPlaceAngle: number;
  /**
   * For wheels, which can't turn in place (M7-2b3): beyond `turnInPlaceAngle`,
   * drive round in an arc at this throttle instead of stopping.
   */
  readonly arcThrottle?: number;
  /** Start slowing this far from the end of the path. */
  readonly slowRadius: number;
  /** Throttle never drops below this while slowing (so it still arrives). */
  readonly minThrottle: number;
  /** Close enough to the end of the path to stop. */
  readonly arriveRadius: number;
  readonly stuck: StuckDef;
  /**
   * For wheels (playtest E14): look along the arc it is about to drive, and
   * back up turning before the nose meets cover, instead of after: a
   * three-point turn. Needs the caller to say what is in the way.
   */
  readonly lookOut?: LookOutDef;
}

export interface LookOutDef {
  /** Cover this far (u) beyond the nose, along the arc it is driving, counts as in the way. */
  readonly reach: number;
  /** Backing up lasts this long (s, whole ticks), turning the way it was steering. */
  readonly backUpTime: number;
  /** At most this many back-ups in a row without passing a waypoint; then it drives on and the stuck check takes over. */
  readonly maxBackUps: number;
}

export interface StuckDef {
  /** How long a stretch of trying to move is judged over (whole ticks). */
  readonly window: number;
  /** Moving less than this over a window counts as stuck... */
  readonly minDistance: number;
  /** ...unless the hull turned at least this much. */
  readonly minTurn: number;
  /** How long to back off when stuck (whole ticks). */
  readonly reverseTime: number;
  /** After this many back-offs without reaching the goal, give up on it. */
  readonly maxAttempts: number;
}
