import { type Quaternion, Vector3 } from '@babylonjs/core';
import type { ArmRest } from '../views/infantry/armReach';
import { ARM_SIDES, type ArmSide } from '../views/infantry/heldArms';
import type { Rig } from '../views/infantry/rig';
import { HIP as HIPS, type Joint, MODEL_PACK_BACK, RADIO } from '../views/infantry/soldierBody';
import type { SoldierKit } from '../../sim/vehicles/InfantryDef';

type Point = readonly [number, number, number];

/** Least and most (rad). */
export type Range = readonly [least: number, most: number];

/** A shape in its bone's own frame (u), as he was baked standing. */
export type PieceShape =
  | { readonly kind: 'capsule'; readonly from: Point; readonly to: Point; readonly radius: number }
  | { readonly kind: 'box'; readonly center: Point; readonly half: Point; readonly round: number }
  | { readonly kind: 'ball'; readonly center: Point; readonly radius: number };

/** Part of a body: its shape, the bone it moves with, and its weight (kg). */
export interface Piece {
  /** The part's own bone, or one it carries stiffly (a hand, a foot). */
  readonly bone: Joint;
  readonly shape: PieceShape;
  readonly mass: number;
}

/**
 * How a part turns against the one it hangs from: a ball joint about its
 * bone's own pitch, yaw and roll axes, or a hinge about one axis.
 */
export type Link =
  | { readonly kind: 'ball'; readonly limits: readonly [Range, Range, Range] }
  | { readonly kind: 'hinge'; readonly axis: Point; readonly limits: Range };

/** One body of the ragdoll: the bone it turns, the part it hangs from and how, and what it is made of. */
export interface Part {
  readonly joint: Joint;
  readonly on?: Joint;
  readonly link?: Link;
  readonly pieces: readonly Piece[];
}

const deg = (degrees: number): number => (degrees * Math.PI) / 180;
const between = (least: number, most: number): Range => [deg(least), deg(most)];

/** His weight (kg) by part, as a man's is spread: half of it in his trunk. */
const MASS = {
  pelvis: 10.5,
  chest: 23,
  head: 5.6,
  arm: 2.1,
  forearm: 1.2,
  hand: 0.55,
  thigh: 7,
  shin: 3.3,
  foot: 1,
} as const;

/**
 * How far each joint turns, about the bone's own pitch, yaw and roll (degrees):
 * a man's range, wide enough for every pose a fall starts him in (tested).
 */
const SPINE = [between(-35, 70), between(-52, 52), between(-30, 30)] as const;
const NECK = [between(-52, 55), between(-78, 78), between(-35, 35)] as const;
const SHOULDER = [between(-160, 80), between(-100, 100), between(-110, 110)] as const;
/** A thigh swings forward (negative pitch) far more than back; it spreads outward further than in. */
const HIP: Readonly<Record<ArmSide, readonly [Range, Range, Range]>> = {
  left: [between(-115, 40), between(-55, 55), between(-65, 30)],
  right: [between(-115, 40), between(-55, 55), between(-30, 65)],
};
/** Knees bend one way (positive pitch). */
const KNEE = between(0, 145);
/** How far an elbow closes from straight. */
const ELBOW_CLOSES = deg(150);

/** Shapes the model soldier's size (u), measured off his mesh. */
const PELVIS: PieceShape = {
  kind: 'box',
  center: [0.004, 0.03, 0.003],
  half: [0.115, 0.055, 0.083],
  round: 0.02,
};
const CHEST: PieceShape = {
  kind: 'box',
  center: [-0.005, 0.215, -0.01],
  half: [0.105, 0.115, 0.095],
  round: 0.045,
};
const HEAD: PieceShape = { kind: 'ball', center: [-0.006, 0.075, 0.012], radius: 0.074 };
const FOOT: PieceShape = {
  kind: 'box',
  center: [0, 0, 0.014],
  half: [0.038, 0.043, 0.09],
  round: 0.012,
};
const RADIUS = { arm: 0.044, forearm: 0.036, hand: 0.058, thigh: 0.063, shin: 0.047 } as const;
/** His calves and boots sit behind the line of his shin bones (u). */
const CALF: Point = [0, 0, -0.024];

/** How far (u) the radio's knobs stand above it. */
const RADIO_KNOBS = 0.025;

/**
 * What a kit carries on his back, in his chest's frame (u, kg): the pack or
 * fuel bottles `soldierBody.withKit` gives the model soldier, measured from
 * its `pack` (tested: his mesh stays inside). Lying on his back, he lies on it.
 */
const GEAR: Partial<Record<SoldierKit, readonly Piece[]>> = {
  'machine-gun': [pack([0, 0.1375, -0.155], [0.097, 0.1225, 0.052], 0.02, 3)],
  // Worn lower, under the tube on his shoulder.
  rocket: [pack([0, 0.1125, -0.155], [0.097, 0.1475, 0.052], 0.02, 3)],
  // The radio (M3e), and its whip as a thin tube: lying on his back, it rests on the floor.
  sergeant: radioGear(),
  flamer: [
    pack([0, 0.195, -0.175], [0.113, 0.155, 0.055], 0.05, 5),
    // The valve on top, and the hose round his right hip to where his gun was.
    tube([0, 0.32, -0.17], [0, 0.37, -0.17], 0.024),
    tube([0.1, 0.06, -0.15], [0.16, 0.04, -0.01], 0.014),
    tube([0.16, 0.04, -0.01], [0.08, 0.11, 0.13], 0.014),
  ],
};

/**
 * The bodies a fallen model soldier is made of (ragdoll plan R1): his trunk in
 * two (with `kit`'s pack, if it has one), his head, and each limb in two, his
 * hands and feet carried stiffly on his forearms and shins. Parents come
 * first. `arms` (M3c) gives him elbows that hinge as his mesh bends.
 */
export function ragdollParts(
  rig: Rig,
  arms: Readonly<Record<ArmSide, ArmRest>>,
  kit: SoldierKit,
): readonly Part[] {
  return [
    { joint: 'pelvis', pieces: [{ bone: 'pelvis', shape: PELVIS, mass: MASS.pelvis }] },
    {
      joint: 'chest',
      on: 'pelvis',
      link: { kind: 'ball', limits: SPINE },
      pieces: [{ bone: 'chest', shape: CHEST, mass: MASS.chest }, ...(GEAR[kit] ?? [])],
    },
    {
      joint: 'head',
      on: 'chest',
      link: { kind: 'ball', limits: NECK },
      pieces: [{ bone: 'head', shape: HEAD, mass: MASS.head }],
    },
    ...ARM_SIDES.flatMap((side) => armParts(rig, side, arms[side])),
    ...ARM_SIDES.flatMap((side) => legParts(rig, side)),
  ];
}

function armParts(rig: Rig, side: ArmSide, rest: ArmRest): Part[] {
  const arm = `arm-${side}` as const;
  const forearm = `forearm-${side}` as const;
  const hand = `hand-${side}` as const;
  const upper: Piece = { bone: arm, shape: capsule(rig[forearm].at, RADIUS.arm), mass: MASS.arm };
  const lower: Piece = {
    bone: forearm,
    shape: capsule(rig[hand].at, RADIUS.forearm),
    mass: MASS.forearm,
  };
  const fist = minus(rest.fist, rest.wrist);
  const grip: Piece = { bone: hand, shape: capsule(fist, RADIUS.hand), mass: MASS.hand };
  return [
    { joint: arm, on: 'chest', link: { kind: 'ball', limits: SHOULDER }, pieces: [upper] },
    { joint: forearm, on: arm, link: elbow(rest), pieces: [lower, grip] },
  ];
}

function legParts(rig: Rig, side: ArmSide): Part[] {
  const thigh = `thigh-${side}` as const;
  const shin = `shin-${side}` as const;
  const foot = `foot-${side}` as const;
  return [
    {
      joint: thigh,
      on: 'pelvis',
      link: { kind: 'ball', limits: HIP[side] },
      pieces: [{ bone: thigh, shape: capsule(rig[shin].at, RADIUS.thigh), mass: MASS.thigh }],
    },
    {
      joint: shin,
      on: thigh,
      link: { kind: 'hinge', axis: [1, 0, 0], limits: KNEE },
      pieces: [
        { bone: shin, shape: capsule(rig[foot].at, RADIUS.shin, CALF), mass: MASS.shin },
        { bone: foot, shape: FOOT, mass: MASS.foot },
      ],
    },
  ];
}

/**
 * The model's elbow (M3c): a hinge about the axis his mesh bends about, from
 * straight to closed. It was baked a little bent, and which way about that
 * axis closes it is measured, not assumed.
 */
function elbow({ shoulder, elbow: at, wrist, hinge }: ArmRest): Link {
  const upper = new Vector3(...minus(at, shoulder)).normalize();
  const lower = new Vector3(...minus(wrist, at)).normalize();
  const axis = new Vector3(...hinge).normalize();
  const bent = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(upper, lower))));
  const closes = Vector3.Dot(axis, Vector3.Cross(upper, lower)) > 0;
  const limits: Range = closes ? [-bent, ELBOW_CLOSES - bent] : [-(ELBOW_CLOSES - bent), bent];
  return { kind: 'hinge', axis: [axis.x, axis.y, axis.z], limits };
}

/**
 * A turn as the physics measures a joint (Rapier): twice the arcsine of each
 * part of the quaternion's axis, with its real part kept positive, so a turn
 * about one axis reads as its angle.
 */
export function jointAngles(turn: Quaternion): [number, number, number] {
  const sign = turn.w < 0 ? -1 : 1;
  const angle = (part: number): number => 2 * Math.asin(Math.min(1, Math.max(-1, part * sign)));
  return [angle(turn.x), angle(turn.y), angle(turn.z)];
}

/** How far (rad) `turn` turns about `axis` (unit), as a hinge about it measures it. */
export function hingeAngle(turn: Quaternion, axis: Point): number {
  const sign = turn.w < 0 ? -1 : 1;
  const along = (turn.x * axis[0] + turn.y * axis[1] + turn.z * axis[2]) * sign;
  return 2 * Math.asin(Math.min(1, Math.max(-1, along)));
}

/** The sergeant's radio and whip (`soldierBody` `RADIO`), set back as on the model, in his chest's frame. */
function radioGear(): Piece[] {
  const inChest = ([x, y, z]: readonly number[]): Point => [
    x ?? 0,
    (y ?? 0) - HIPS.height,
    (z ?? 0) - MODEL_PACK_BACK,
  ];
  const [width, height, depth] = RADIO.half;
  const [x, y, z] = RADIO.whipTip;
  // Its knobs stand a little above its top.
  const [cx, cy, cz] = inChest(RADIO.center);
  const knobs = RADIO_KNOBS / 2;
  return [
    pack([cx, cy + knobs, cz], [width, height + knobs, depth], 0.02, 3),
    tube(inChest(RADIO.whipFoot), inChest([x, y + 0.012, z]), RADIO.knob),
  ];
}

/** A capsule from the bone's pivot to `to`, both ends moved by `offset`. */
function pack(center: Point, half: Point, round: number, mass: number): Piece {
  return { bone: 'chest', shape: { kind: 'box', center, half, round }, mass };
}

/** A length of the flamer's valve or hose, as thick as `soldierBody`'s (u). */
function tube(from: Point, to: Point, radius: number): Piece {
  return { bone: 'chest', shape: { kind: 'capsule', from, to, radius }, mass: 0.1 };
}

function capsule(to: Point, radius: number, offset: Point = [0, 0, 0]): PieceShape {
  const from: Point = [offset[0], offset[1], offset[2]];
  return {
    kind: 'capsule',
    from,
    to: [to[0] + offset[0], to[1] + offset[1], to[2] + offset[2]],
    radius,
  };
}

function minus(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
