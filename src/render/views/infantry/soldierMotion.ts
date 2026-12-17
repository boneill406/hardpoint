import { lerpAngle } from '../../../sim/core/angles';
import { clamp } from '../../../sim/core/scalar';
import { Vec2 } from '../../../sim/core/Vec2';
import type { SoldierSpot } from '../../../sim/vehicles/InfantryDef';

/** One soldier as drawn. The sim only knows the squad; this is how it looks on the ground. */
export interface SoldierPose {
  readonly position: Vec2;
  readonly heading: number;
  /** Through the walking cycle (rad). */
  readonly stride: number;
  /** 0 standing still … 1 running flat out: how far the legs swing. */
  readonly effort: number;
  /** 0 upright … 1 flat on the ground (pinned). */
  readonly prone: number;
}

/** How quickly a soldier closes on their place in the formation (per s): they trail it a little on the move. */
const KEEP_UP = 10;
/** How quickly they turn (per s), drop and get up (per s). */
const TURN = 9;
const DROP = 7;
/** Stride angle per u walked (rad): about one step every 0.45 u. */
const STRIDE_PER_UNIT = 7;
/** Speed (u/s) at which the legs swing fully. */
const FULL_STRIDE_SPEED = 2.2;
/** Further than this (u) from their place, they were put there, not walking. */
const TELEPORT = 4;

/** Where `spot` is with the squad at `center` facing `heading`. */
export function soldierPlace(spot: SoldierSpot, center: Vec2, heading: number): Vec2 {
  return center
    .add(Vec2.fromHeading(heading).scale(spot.forward))
    .add(Vec2.fromHeading(heading + Math.PI / 2).scale(spot.right));
}

export function standingAt(place: Vec2, heading: number): SoldierPose {
  return { position: place, heading, stride: 0, effort: 0, prone: 0 };
}

/** One frame: the soldier makes for `place` and turns to `heading`, or lies down where they land. */
export function stepSoldier(
  pose: SoldierPose,
  place: Vec2,
  heading: number,
  pinned: boolean,
  seconds: number,
): SoldierPose {
  if (seconds <= 0) {
    return pose;
  }
  if (pose.position.distanceTo(place) > TELEPORT) {
    return standingAt(place, heading);
  }
  const position = pose.position.lerp(place, ease(KEEP_UP, seconds));
  const walked = position.distanceTo(pose.position);
  const effort = clamp(walked / seconds / FULL_STRIDE_SPEED, 0, 1);
  return {
    position,
    heading: lerpAngle(pose.heading, heading, ease(TURN, seconds)),
    stride: (pose.stride + walked * STRIDE_PER_UNIT) % (2 * Math.PI),
    effort: pose.effort + (effort - pose.effort) * ease(12, seconds),
    prone: pose.prone + ((pinned ? 1 : 0) - pose.prone) * ease(DROP, seconds),
  };
}

/** A hit soldier: `tip` (rad, backward) and `opacity` at `age` seconds; undefined once gone. */
export function fallAt(
  age: number,
): { readonly tip: number; readonly opacity: number } | undefined {
  const { tip, lie, fade } = FALL;
  if (age >= tip + lie + fade) {
    return undefined;
  }
  const through = clamp(age / tip, 0, 1);
  return {
    tip: (through * through * Math.PI) / 2,
    opacity: 1 - clamp((age - tip - lie) / fade, 0, 1),
  };
}

/** Seconds to go down, lie there, and fade. */
const FALL = { tip: 0.3, lie: 1.2, fade: 0.6 };

function ease(rate: number, seconds: number): number {
  return 1 - Math.exp(-rate * seconds);
}
