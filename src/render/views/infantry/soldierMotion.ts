import { angleDelta, lerpAngle } from '../../../sim/core/angles';
import { clamp } from '../../../sim/core/scalar';
import type { Vec2 } from '../../../sim/core/Vec2';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { strideLength } from './gait';

/** One soldier as drawn. The sim knows where he is and which way he faces; the rest is for show. */
export interface SoldierPose {
  readonly position: Vec2;
  readonly heading: number;
  /** Through the walking cycle (rad). */
  readonly stride: number;
  /** How fast his legs carry him (u/s), smoothed. */
  readonly speed: number;
  /** Which way his legs point against his chest (rad): he walks one way and aims another. */
  readonly hips: number;
  /** 0 upright … 1 down on one knee: a heavy weapon's man standing still, or anyone bent over as he edges along. */
  readonly crouch: number;
  /** Seconds he has been standing. */
  readonly still: number;
  /** 0 gun across his chest, running … 1 up and aimed. */
  readonly ready: number;
  /** 0 upright … 1 flat on the ground (pinned). */
  readonly prone: number;
  /** How far (u) off the ground he is, jumping clear of a tank. */
  readonly lift: number;
}

/** How quickly he turns, and drops or gets up (per s). */
const TURN = 14;
const DROP = 9;
/** Slower than this (u/s) he is standing. */
const STANDING = 0.15;
/** One who shoots kneeling goes down once he has stood this long (s), this quickly (per s). */
const KNEEL = { after: 0.6, rate: 9 };
/** Moving slower than this (u/s), edging round cover, anyone is this far down. */
const EDGING = { speed: 1.9, crouch: 0.5 };
/** Further than this (u) in one frame, he was put there, not walking. */
const TELEPORT = 2;

/** Who goes down on a knee to shoot: the men with heavy weapons. All of them doing it looked odd (Brendan, 2026-12-31). */
export function shootsKneeling(kit: SoldierKit): boolean {
  return kit === 'machine-gun' || kit === 'rocket';
}

export function standingAt(place: Vec2, heading: number): SoldierPose {
  return {
    position: place,
    heading,
    stride: 0,
    speed: 0,
    hips: 0,
    crouch: 0,
    still: 0,
    ready: 1,
    prone: 0,
    lift: 0,
  };
}

/** One frame: the soldier is now at `place`, facing `heading`, upright or (`pinned`) flat on the ground; `kneels`, he takes a knee when he stops. */
export function stepSoldier(
  pose: SoldierPose,
  place: Vec2,
  heading: number,
  pinned: boolean,
  kneels: boolean,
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
  const now = walked / seconds;
  // Jumping, he goes headfirst; on the ground he stays the way he landed.
  const jumping = pinned && now > JUMP.slowest;
  const down = pinned ? pose.heading : heading;
  const toward = jumping ? place.sub(pose.position).heading() : down;
  const speed = pose.speed + (now - pose.speed) * ease(12, seconds);
  const still = now < STANDING ? pose.still + seconds : 0;
  const ease01 = (from: number, to: number, rate: number): number =>
    from + (to - from) * ease(rate, seconds);
  return {
    position: place,
    heading: lerpAngle(pose.heading, toward, ease(jumping ? JUMP.turn : TURN, seconds)),
    stride:
      (pose.stride + (direction * walked * 2 * Math.PI) / strideLength(speed)) % (2 * Math.PI),
    speed,
    hips: ease01(pose.hips, turn, TURN),
    crouch: ease01(pose.crouch, crouchFor(now, still, kneels), KNEEL.rate),
    still,
    ready: ease01(pose.ready, now < EDGING.speed ? 1 : 0, 10),
    lift: ease01(pose.lift, jumping ? jumpHeight(now) : 0, JUMP.turn),
    prone: ease01(pose.prone, pinned ? 1 : 0, DROP),
  };
}

function crouchFor(speed: number, still: number, kneels: boolean): number {
  if (speed < STANDING) {
    return kneels && still > KNEEL.after ? 1 : 0;
  }
  return speed < EDGING.speed ? EDGING.crouch : 0;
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

/** Walking further off his facing than this (rad), he steps backward. */
const BACKWARD = (100 * Math.PI) / 180;

function ease(rate: number, seconds: number): number {
  return 1 - Math.exp(-rate * seconds);
}
