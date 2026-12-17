import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { clamp } from '../../../sim/core/scalar';
import { legJoints, reachOf, type LegJoints } from './gait';
import { HIP, LEG } from './soldierBody';
import type { SoldierPose } from './soldierMotion';

interface Turn {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
}

/** Every joint's angle (rad) for one frame, and where the whole of him is. */
export interface BodyJoints {
  /** Tipped over: forward (positive) lying down, backward when hit. */
  readonly body: number;
  /** How far his feet's level is off the floor, and forward (u): negative when his legs are bent. */
  readonly height: number;
  readonly back: number;
  readonly pelvis: Turn;
  readonly chest: Turn;
  readonly arms: Omit<Turn, 'roll'>;
  readonly head: Omit<Turn, 'roll'>;
  readonly legs: readonly [LegJoints, LegJoints];
  readonly gunDrop: number;
}

/** Keeps the toes out of the floor (u): below it, they'd show as if seen through cover. */
const LIFT = 0.012;
/** Lying down: how high his middle is (u), his chest raised on his elbows, gun and face ahead (rad). */
const LYING = { height: 0.14, chest: -0.3, arms: -(Math.PI / 2 - 0.3), head: -0.95 };
/** Going down or getting up, his toes swing below his heels: this much higher half way (u). */
const TIPPING = 0.045;
/** Leaning into a run, and over his gun when crouched (rad). */
const LEAN = { run: 0.3, crouch: 0.16 };
const FLAT_OUT = 2.6;
/** In a run his hips and shoulders turn against each other, and his hips drop on the side of the free leg (rad). */
const SWAY = { pelvis: 0.14, chest: 0.2, roll: 0.05 };
/** Both feet off the ground between steps: his hips rise no less than this over a straight-legged stand (u). */
const FLIGHT = { drop: 0.05, bounce: 0.022 };
/** Running, the gun comes down across his chest (rad). */
const CARRY = { pitch: 0.42, yaw: -0.5 };

/**
 * A soldier's joints for how he is moving (infantry plan). His feet decide how
 * high he rides: the lower of the two always touches the ground, except in the
 * flight of a run, so he sinks and rises with each step as people do.
 */
export function bodyJoints(pose: SoldierPose, kit: SoldierKit): BodyJoints {
  const upright = 1 - pose.prone;
  const pace = clamp(pose.speed / FLAT_OUT, 0, 1);
  const legs = ([-1, 1] as const).map((side) =>
    scaled(legJoints(pose.stride, pose.speed, pose.crouch, side), upright),
  ) as [LegJoints, LegJoints];
  const planted = Math.max(reachOf(legs[0], LEG), reachOf(legs[1], LEG));
  const flying = HIP.height - FLIGHT.drop - FLIGHT.bounce * Math.cos(2 * pose.stride + 1);
  const run = clamp((pose.speed - 1.6) / 0.8, 0, 1);
  const hips = Math.max(planted, planted + (flying - planted) * run);
  const height =
    (hips - HIP.height + LIFT) * upright +
    pose.prone * LYING.height +
    TIPPING * 4 * pose.prone * upright +
    pose.lift;
  const swing = Math.cos(pose.stride) * pace * upright;
  const lean = (LEAN.run * pace * (1 - pose.crouch) + LEAN.crouch * pose.crouch) * upright;
  // A flamer sprays as he comes; a tube stays on its shoulder.
  const carried = kit === 'flamer' || kit === 'rocket' ? 0 : (1 - pose.ready) * upright;
  const pelvisYaw = pose.hips * upright + SWAY.pelvis * swing;
  const chestYaw = -SWAY.chest * swing * (1 - pose.ready * 0.8);
  return {
    body: (pose.prone * Math.PI) / 2,
    height,
    // Lying down, the feet go back so the middle stays where it stood.
    back: -pose.prone * HIP.height,
    pelvis: { pitch: 0, yaw: pelvisYaw, roll: SWAY.roll * Math.sin(pose.stride) * pace * upright },
    // On the pelvis, but facing his aim whichever way his legs go.
    chest: { pitch: lean + LYING.chest * pose.prone, yaw: chestYaw - pelvisYaw, roll: 0 },
    // The gun stays level though he leans, and points ahead of him when he lies on it.
    arms: {
      pitch: CARRY.pitch * carried - lean + LYING.arms * pose.prone,
      yaw: CARRY.yaw * carried,
    },
    head: { pitch: -lean * 0.8 + LYING.head * pose.prone, yaw: -chestYaw },
    legs,
    gunDrop: Math.max(0, -height) * upright,
  };
}

function scaled({ hip, knee, ankle }: LegJoints, by: number): LegJoints {
  return { hip: hip * by, knee: knee * by, ankle: ankle * by };
}
