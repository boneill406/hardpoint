import { angleDelta, lerpAngle } from '../../../sim/core/angles';
import { clamp } from '../../../sim/core/scalar';
import type { Vec2 } from '../../../sim/core/Vec2';

/** One soldier as drawn. The sim knows where he is and which way he faces; the rest is for show. */
export interface SoldierPose {
  readonly position: Vec2;
  readonly heading: number;
  /** Through the walking cycle (rad). */
  readonly stride: number;
  /** 0 standing still … 1 running flat out: how far the legs swing. */
  readonly effort: number;
  /** Which way his legs point against his chest (rad): he walks one way and aims another. */
  readonly hips: number;
  /** 0 upright … 1 flat on the ground (pinned). */
  readonly prone: number;
  /** How far (u) off the ground he is, jumping clear of a tank. */
  readonly lift: number;
}

/** How quickly he turns, and drops or gets up (per s). */
const TURN = 14;
const DROP = 9;
/** Stride angle per u walked (rad): about one step every 0.45 u. */
const STRIDE_PER_UNIT = 7;
/** Speed (u/s) at which the legs swing fully. */
const FULL_STRIDE_SPEED = 2.2;
/** Further than this (u) in one frame, he was put there, not walking. */
const TELEPORT = 2;

export function standingAt(place: Vec2, heading: number): SoldierPose {
  return { position: place, heading, stride: 0, effort: 0, hips: 0, prone: 0, lift: 0 };
}

/** One frame: the soldier is now at `place`, facing `heading`, upright or (`pinned`) flat on the ground. */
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
  const walked = place.distanceTo(pose.position);
  const { turn, direction } =
    walked > 1e-4 ? legsFor(place.sub(pose.position).heading(), heading) : STILL;
  const speed = walked / seconds;
  // Jumping, he goes headfirst; on the ground he stays the way he landed.
  const jumping = pinned && speed > JUMP.slowest;
  const down = pinned ? pose.heading : heading;
  const toward = jumping ? place.sub(pose.position).heading() : down;
  const effort = clamp(walked / seconds / FULL_STRIDE_SPEED, 0, 1);
  return {
    position: place,
    heading: lerpAngle(pose.heading, toward, ease(jumping ? JUMP.turn : TURN, seconds)),
    stride: (pose.stride + direction * walked * STRIDE_PER_UNIT) % (2 * Math.PI),
    hips: pose.hips + (turn - pose.hips) * ease(TURN, seconds),
    effort: pose.effort + (effort - pose.effort) * ease(12, seconds),
    lift: pose.lift + ((jumping ? jumpHeight(speed) : 0) - pose.lift) * ease(JUMP.turn, seconds),
    prone: pose.prone + ((pinned ? 1 : 0) - pose.prone) * ease(DROP, seconds),
  };
}

/** A jump is faster (u/s) than he walks: it starts at `fastest` and slows till he is down. */
const JUMP = { slowest: 2.9, fastest: 5.5, height: 0.4, turn: 25 };

/** Up and down again as the leap slows, since the sim only says how fast he slides. */
function jumpHeight(speed: number): number {
  const through = clamp((JUMP.fastest - speed) / (JUMP.fastest - JUMP.slowest), 0, 1);
  return JUMP.height * 4 * through * (1 - through);
}

const STILL = { turn: 0, direction: 1 };

/** Legs toward the way he goes, or, going backward, the opposite way and stepping back. */
function legsFor(
  way: number,
  facing: number,
): { readonly turn: number; readonly direction: number } {
  const off = angleDelta(facing, way);
  return Math.abs(off) <= BACKWARD
    ? { turn: off, direction: 1 }
    : { turn: off - Math.sign(off) * Math.PI, direction: -1 };
}

/**
 * One leg's bend (rad): hip negative is forward, knee positive is foot back.
 * Walking, the knee folds as the leg comes through. Standing, a fighting
 * stance: left foot ahead, knees a little bent. Lying down, straight.
 */
export function legAngles(
  pose: Pick<SoldierPose, 'stride' | 'effort' | 'prone'>,
  side: -1 | 1,
): { readonly hip: number; readonly knee: number } {
  const upright = 1 - pose.prone;
  const phase = pose.stride + (side === 1 ? Math.PI : 0);
  const stance = side === -1 ? STANCE.front : STANCE.back;
  const walking = {
    hip: -SWING * Math.sin(phase),
    knee: 0.15 + FOLD * Math.max(0, Math.cos(phase)),
  };
  const mix = (still: number, moving: number): number =>
    (still + (moving - still) * pose.effort) * upright;
  return { hip: mix(stance.hip, walking.hip), knee: mix(stance.knee, walking.knee) };
}

/** How far (rad) the legs swing at a run, and the knee folds. */
const SWING = 0.7;
const FOLD = 1.1;
const STANCE = { front: { hip: -0.42, knee: 0.42 }, back: { hip: 0.05, knee: 0 } };
/** Walking further off his facing than this (rad), he steps backward. */
const BACKWARD = (100 * Math.PI) / 180;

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
