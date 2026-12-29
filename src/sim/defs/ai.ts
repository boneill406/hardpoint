import type { AiDef } from '../ai/AiDef';
import type { NavGridOptions } from '../ai/NavGrid';
import type { CornerDef } from '../ai/Corners';
import type { InfantryAiDef } from '../ai/InfantryAiDef';
import type { ScoutAiDef } from '../ai/ScoutAiDef';
import type { SentryAiDef } from '../ai/SentryAiDef';
import type { SquadAiDef } from '../ai/SquadAiDef';
import { degToRad } from '../core/angles';

// AI tuning (GDD §5, M4 plan). Starting values: edit and save to try them in play.

/**
 * The navigation grid (M4 plan D2): 0.5 u cells; every point of an open cell
 * is at least 1.0 u from walls and cover (tank half-width 0.8 + margin), so a
 * tank anywhere on a path keeps its hull clear while driving past.
 */
export const NAV_GRID: NavGridOptions = { cellSize: 0.5, clearance: 1.0 };

/** The same for soldiers (0.25 u round), in finer cells: they hug walls tanks have to clear. */
export const FOOT_GRID: NavGridOptions = { cellSize: 0.25, clearance: 0.27 };

/** Line of sight (M4 plan D5): a thin circle swept along the line, so a shot-width gap counts as clear. */
export const SIGHT = { radius: 0.1 };

/**
 * Other tanks in pathfinding (M4 plan D6): cells within `radius` (u) of
 * another vehicle's center cost `cost` extra each (a cell step costs 1), so
 * paths bend around tanks without treating them as walls.
 */
export const VEHICLE_AVOIDANCE = { radius: 2.5, cost: 4 };

/** The same for a tank near soldiers of its own side that it can see: it would kill them. */
export const SOLDIER_AVOIDANCE = { radius: 1.8, cost: 10 };

/**
 * Path cost near burning napalm (walker spike): cells within `margin` u of a
 * fire patch's edge cost `cost` extra, so the AI drives round fire when it
 * reasonably can, and through it when there is no other way. Soldiers go a very
 * long way round.
 */
export const FIRE_AVOIDANCE = { margin: 1.2, cost: 12, onFoot: 150 };

/**
 * Path cost near enemy mines the AI can see (walker spike; Brendan): cells
 * within the trigger radius + `margin` u (about a hull's half-width plus a
 * little) cost `cost` extra, more than fire, since a mine hurts more. Mines
 * behind cover go unseen, and catch it out.
 */
export const MINE_AVOIDANCE = { margin: 1.2, cost: 30 };

/** The slice's insurgent (M4 plan starting values). */
export const INSURGENT_AI: AiDef = {
  kind: 'tank',
  driving: {
    lookAhead: 2,
    fullTurnAngle: degToRad(25),
    turnInPlaceAngle: degToRad(60),
    slowRadius: 2,
    minThrottle: 0.25,
    arriveRadius: 0.5,
    stuck: {
      window: 1,
      minDistance: 0.3,
      minTurn: degToRad(15),
      reverseTime: 0.6,
      maxAttempts: 3,
    },
  },
  engage: {
    rings: [8, 10, 12],
    samplesPerRing: 24,
    replanInterval: 0.5,
    hullTolerance: degToRad(15),
    turretTolerance: degToRad(2),
    holdSlack: 3,
    // Shell 0.07 + ~0.25 for the 3° spread cone at 10 u.
    allyCheckRadius: 0.3,
    lostSightTime: 1.5,
    gunBlockedTime: 1,
    standWithin: 0,
    behindAngle: degToRad(135),
    behindDistance: 8,
    // P41 (Brendan: they wait until you're close, while you can shoot across the map); was 16.
    maxRange: 20,
    // M7-2 (Brendan: "too easy"): shoots on the way in, and leads you enough that driving straight gets you hit.
    fireOnMove: true,
    aimLead: 0.5,
    allySpacing: 4,
    allyPenalty: 6,
    coverRadius: 2,
    coverBonus: 4,
    minMove: 3,
    smoke: { hides: true, scatter: 1.5, answerFor: 2 },
    // M7-2b1b (Brendan: enemies don't use cover or flank). Hides after about three shots in four (was half).
    hide: {
      chance: 0.75,
      searchRadius: 5,
      maxDrive: 7,
      halfWidth: 0.7,
      coverRadius: 1.5,
      minFromTarget: 5,
      lingerTime: 0.5,
      maxTime: 4,
    },
    stealth: { seen: 0.6, open: 0.2 },
    // Worth a drive of up to 24 u to come at you from the side.
    flank: { penalty: 24, angle: degToRad(90) },
    push: { closeTo: 0, clearAhead: 1 },
    // Brendan, 2026-12-29: hunting you, they should break your cover more often. Heavies do too.
    breach: { after: 0.75, within: 5 },
  },
};

/**
 * The heavy tank (M7-2b): stands its ground. Close up it turns to face you
 * instead of driving off to a better spot, even with you behind it: it can't
 * outrun or outturn you, so getting round it is your reward. With you in
 * front it keeps coming, to pin you while the light tanks work round
 * (M7-2b1b); it never hides or flanks.
 */
export const HEAVY_AI: AiDef = {
  ...INSURGENT_AI,
  driving: {
    ...INSURGENT_AI.driving,
    // Half of the light tank's 0.6 s would go on its gear change: it never got clear of a corner.
    stuck: { ...INSURGENT_AI.driving.stuck, reverseTime: 1.5 },
  },
  engage: {
    ...INSURGENT_AI.engage,
    // Its big gun reaches furthest (P41): it shells you on the way in, 1 s of warning each time.
    maxRange: 26,
    standWithin: 12,
    behindDistance: 0,
    hide: { ...INSURGENT_AI.engage.hide, chance: 0 },
    flank: { ...INSURGENT_AI.engage.flank, penalty: 0 },
    // Comes straight at you, in plain view.
    stealth: { seen: 0, open: 0 },
    push: { closeTo: 4.5, clearAhead: 1 },
    smoke: { ...INSURGENT_AI.engage.smoke, hides: false },
  },
};

/**
 * The scout (M7-2b3): circles you at about 6.5 u and never stops. Two shorter
 * strides when the first leads into cover; turns back when the road round is
 * half as long again as the straight line.
 */
export const SCOUT_AI: ScoutAiDef = {
  kind: 'scout',
  driving: {
    lookAhead: 2,
    fullTurnAngle: degToRad(20),
    turnInPlaceAngle: degToRad(70),
    arcThrottle: 0.5,
    slowRadius: 0.5, // barely slows: the next point is picked as it gets there
    minThrottle: 0.5,
    arriveRadius: 1.2,
    stuck: {
      window: 0.5,
      minDistance: 0.3,
      minTurn: degToRad(10),
      reverseTime: 0.8,
      maxAttempts: 3,
    },
    // Playtest E14: it snagged on crates, turning as hard as wheels allow.
    lookOut: { reach: 0.8, backUpTime: 0.5, maxBackUps: 4 },
  },
  circle: {
    radii: [8, 6.5, 9.5],
    strides: [degToRad(55), degToRad(35), degToRad(80)],
    maxDetour: 1.5,
    replanInterval: 0.5,
  },
  gun: {
    range: 13,
    tolerance: degToRad(4),
    holdSlack: 3,
    aimLead: 0.5,
    allyCheckRadius: 0.25,
  },
  rush: { beyond: 6, findsWithin: 4, scatter: 1.5 },
};

/** How a soldier leans round a corner. */
const SOLDIER_CORNER: CornerDef = {
  standOff: 0.3,
  halfWidth: 0.25,
  maxBack: 1.4,
  maxStep: 1.75,
};

/** Ground for a team at rifle range (infantry plan). Nobody strays more than `leash` from it. */
const RIFLE_GROUND: SquadAiDef = {
  spots: {
    rings: [11, 13.5, 16],
    samplesPerRing: 24,
    allySpacing: 5,
    allyPenalty: 8,
    coverRadius: 2,
    coverBonus: 14,
    minMove: 4,
    // Worth a walk of up to 26 u to have the two teams shoot from different sides.
    flank: { penalty: 26, angle: degToRad(100) },
  },
  corners: SOLDIER_CORNER,
  leash: 4.5,
  spacing: 1.2,
  minRange: 7,
  press: { step: 2, closest: 7.5 },
  holdTime: 20,
  lostTime: 1,
  // Starting numbers (P2a).
  contact: { forget: 5, reach: 6 },
};

/** A flamer fights from close up, but never right under your tracks. */
const FLAME_GROUND: SquadAiDef = {
  spots: { ...RIFLE_GROUND.spots, rings: [4, 5.5], coverBonus: 0, minMove: 2 },
  leash: RIFLE_GROUND.leash,
  spacing: RIFLE_GROUND.spacing,
  lostTime: RIFLE_GROUND.lostTime,
  minRange: 2.8,
  holdTime: 5,
};

/** A rifleman: keeps to cover, leans out round a corner, shoots for a few seconds, steps back. */
export const RIFLE_AI: InfantryAiDef = {
  kind: 'infantry',
  squad: RIFLE_GROUND,
  driving: {
    ...INSURGENT_AI.driving,
    lookAhead: 0.6,
    slowRadius: 0.5,
    arriveRadius: 0.25,
  },
  maxRange: 21,
  shootTime: 2.2,
  nerve: 0.6,
  duckToReload: false,
  // Seeing you on his way, he fires as he goes, wide (P2c, `InfantryDef.movingSpread`).
  fireOnMove: true,
  peek: {
    ...SOLDIER_CORNER,
    search: 8,
    dash: 7,
    restTime: 1.6,
    patience: 2.5,
    turns: 4,
    turnsOnTheWay: 2,
    pace: 0.5,
  },
  stealth: { seen: 3, open: 0.5 },
  dodgeWithin: 4,
  gun: {
    tolerance: degToRad(5),
    holdSlack: 2,
    aimLead: 0.4,
    // Three or four shots, a breath.
    burst: { on: 0.4, off: 0.8 },
  },
};

/**
 * The sergeant (P3): a rifleman's habits with a submachine gun's shorter
 * reach, and grenades for a tank parked 2 s, or one that hid behind cover
 * where the squad last saw it. Starting numbers.
 */
export const SERGEANT_AI: InfantryAiDef = {
  ...RIFLE_AI,
  maxRange: 17,
  // Long bursts: thirty rounds go fast.
  gun: { ...RIFLE_AI.gun, burst: { on: 0.6, off: 0.6 } },
  grenade: {
    parked: { seconds: 2, within: 1 },
    sightedWithin: 4,
    landsWithin: 1.2,
    friendRoom: 2.4,
    giveUp: 1.6,
  },
};

/** Stops to fire one rocket, then keeps out of sight until the next is loaded. */
export const ROCKET_AI: InfantryAiDef = {
  ...RIFLE_AI,
  maxRange: 23,
  duckToReload: true,
  // A rocket wants a steady shoulder: he stops for it.
  fireOnMove: false,
  gun: { tolerance: degToRad(3), holdSlack: 3, aimLead: 0.5 },
};

/** Keeps firing from one place until his gun overheats: the fire the others move under. */
export const GUNNER_AI: InfantryAiDef = {
  ...RIFLE_AI,
  shootTime: 8,
  nerve: 1,
  gun: { tolerance: degToRad(4), holdSlack: 4, aimLead: 0.3 },
};

/** Sneaks up while the rifles keep you busy, then walks at you with the flame on. */
export const FLAME_AI: InfantryAiDef = {
  kind: 'infantry',
  squad: FLAME_GROUND,
  driving: RIFLE_AI.driving,
  maxRange: 4.8,
  shootTime: 3,
  nerve: Number.POSITIVE_INFINITY,
  duckToReload: false,
  fireOnMove: true,
  stealth: { seen: 3, open: 0.5 },
  dodgeWithin: 2.5,
  gun: { tolerance: degToRad(12), holdSlack: 2, aimLead: 0 },
};

/**
 * A deployed sentry (walker spike; Brendan's picks): shoots the nearest enemy
 * it can see within 16 u (the insurgents' own reach until P41), once its gun is within
 * 3° of it, after 1 s to unfold. Starting numbers.
 */
export const SENTRY_AI: SentryAiDef = {
  // Brendan: ready only once its legs are down; a full second (was 0.6).
  setupSeconds: 1,
  range: 16,
  turretTolerance: degToRad(3),
  // MG round 0.04 + ~0.15 for its 1° spread at 16 u.
  allyCheckRadius: 0.2,
};
