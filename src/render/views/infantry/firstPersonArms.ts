import type { Matrix } from '@babylonjs/core';
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { ArmAngles } from './armReach';
import { ARM_SIDES, type ArmSide } from './heldArms';
import { type Angles, type FullPose, modelRig, placeJoints } from './rig';
import { type Joint, JOINTS } from './soldierBody';
import type { SoldierModel } from './soldierModel';

/**
 * What you see of yourself through your own eyes (soldier models M3d): your
 * forearms and gloved hands. Your upper arms stay out of the view, below
 * and beside it.
 */
export const SEEN_JOINTS: readonly Joint[] = [
  'forearm-left',
  'hand-left',
  'forearm-right',
  'hand-right',
];

/**
 * The support hand's thumb as the mesh was baked (figure space, u): the box
 * its vertices lie in, and its root. Baked for a rifle's handguard, it lies
 * along it; turned palm up onto the weapon pack's guns (M3c), it stands
 * straight up beside them (T-210), the one part of his hands you'd see past
 * a machine gun, rocket tube or flamer.
 */
export const SUPPORT_THUMB = {
  from: [0.015, 0.603, 0.255],
  to: [0.056, 0.64, 0.335],
  root: [0.04, 0.614, 0.25],
} as const;

/** Where the support thumb points once laid (figure space): forward, in toward the gun and down onto it. */
const THUMB_ALONG = new Vector3(0.35, -0.3, 1);

/** Part of the model soldier's mesh, posed and baked: no joints left in it. */
export interface PosedPart {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
}

/**
 * The model soldier's forearms and hands as they hold his gun (`heldArms`,
 * M3c), baked where they are when he stands straight: the same skinning his
 * body is drawn with, done once here, so in first person you see the arms
 * the others see on you, not ones built apart. Only whole triangles of
 * `SEEN_JOINTS` are kept: the sleeve ends just past each elbow. The
 * support thumb is then laid forward along the gun (`layThumb`).
 */
export function firstPersonArms(
  model: SoldierModel,
  held: Partial<Record<ArmSide, ArmAngles>>,
): PosedPart {
  const rig = modelRig(model.arms);
  const bind = placeJoints(poseOf({}), Vector3.Zero(), rig);
  const posed = placeJoints(poseOf(held), Vector3.Zero(), rig);
  const skins = JOINTS.map((joint) => skin(bind.get(joint), posed.get(joint)));
  const seen = new Set(SEEN_JOINTS.map((joint) => JOINTS.indexOf(joint)));
  const count = model.positions.length / 3;
  /** Each kept vertex's new index, or −1. */
  const kept = new Int32Array(count).fill(-1);
  const order: number[] = [];
  for (let v = 0; v < count; v++) {
    if (seen.has(model.vertexJoints[v * 4] ?? -1)) {
      kept[v] = order.length;
      order.push(v);
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < model.indices.length; i += 3) {
    const corners = [0, 1, 2].map((c) => kept[model.indices[i + c] ?? 0] ?? -1);
    if (corners.every((corner) => corner >= 0)) {
      indices.push(...corners);
    }
  }
  const positions = new Float32Array(order.length * 3);
  const normals = new Float32Array(order.length * 3);
  const uvs = new Float32Array(order.length * 2);
  order.forEach((v, n) => {
    const at = Vector3.Zero();
    const facing = Vector3.Zero();
    const point = Vector3.FromArray(model.positions, v * 3);
    const normal = Vector3.FromArray(model.normals, v * 3);
    for (let k = 0; k < 4; k++) {
      const weight = model.vertexWeights[v * 4 + k] ?? 0;
      const matrix = skins[model.vertexJoints[v * 4 + k] ?? 0];
      if (weight > 0 && matrix !== undefined) {
        at.addInPlace(Vector3.TransformCoordinates(point, matrix).scale(weight));
        facing.addInPlace(Vector3.TransformNormal(normal, matrix).scale(weight));
      }
    }
    at.toArray(positions, n * 3);
    facing.normalize().toArray(normals, n * 3);
    uvs[n * 2] = model.uvs[v * 2] ?? 0;
    uvs[n * 2 + 1] = model.uvs[v * 2 + 1] ?? 0;
  });
  const thumb = order.flatMap((v, n) => (inThumb(model, v) ? [n] : []));
  const hand = skins[JOINTS.indexOf('hand-left')];
  if (hand !== undefined) {
    const root = Vector3.TransformCoordinates(Vector3.FromArray(SUPPORT_THUMB.root), hand);
    layThumb(positions, normals, thumb, root, THUMB_ALONG);
  }
  return { positions, normals, uvs, indices: Uint32Array.from(indices) };
}

/**
 * Turns the thumb's vertices (`thumb`, indices into `positions`) about its
 * `root` so it points `along` (from its root to the middle of it), as a
 * thumb laid along a gun's side does.
 */
export function layThumb(
  positions: Float32Array,
  normals: Float32Array,
  thumb: readonly number[],
  root: Vector3,
  along: Vector3,
): void {
  if (thumb.length === 0) {
    return;
  }
  const middle = Vector3.Zero();
  for (const n of thumb) {
    middle.addInPlace(Vector3.FromArray(positions, n * 3));
  }
  middle.scaleInPlace(1 / thumb.length);
  const points = middle.subtract(root);
  if (points.lengthSquared() === 0) {
    return;
  }
  const turn = new Quaternion();
  Quaternion.FromUnitVectorsToRef(points.normalize(), along.normalizeToNew(), turn);
  for (const n of thumb) {
    const at = Vector3.FromArray(positions, n * 3).subtract(root);
    at.rotateByQuaternionToRef(turn, at)
      .addInPlace(root)
      .toArray(positions, n * 3);
    const normal = Vector3.FromArray(normals, n * 3);
    normal.rotateByQuaternionToRef(turn, normal).toArray(normals, n * 3);
  }
}

/** Whether vertex `v` is the support hand's thumb. */
function inThumb(model: SoldierModel, v: number): boolean {
  if (model.vertexJoints[v * 4] !== JOINTS.indexOf('hand-left')) {
    return false;
  }
  const { from, to } = SUPPORT_THUMB;
  return [0, 1, 2].every((c) => {
    const at = model.positions[v * 3 + c] ?? 0;
    return at >= (from[c] ?? 0) && at <= (to[c] ?? 0);
  });
}

/** Standing straight, his arms turned as `held` says. */
function poseOf(held: Partial<Record<ArmSide, ArmAngles>>): FullPose {
  const straight: Angles = [0, 0, 0];
  const pose = Object.fromEntries(JOINTS.map((joint) => [joint, straight])) as Record<
    Joint,
    Angles
  >;
  for (const side of ARM_SIDES) {
    const angles = held[side];
    if (angles !== undefined) {
      pose[`arm-${side}`] = angles.arm;
      pose[`forearm-${side}`] = angles.forearm;
      pose[`hand-${side}`] = angles.hand;
    }
  }
  return pose;
}

/** What a vertex bound to a joint at `bind` goes through to follow it to `posed`. */
function skin(bind: Matrix | undefined, posed: Matrix | undefined): Matrix | undefined {
  return bind === undefined || posed === undefined
    ? undefined
    : bind.clone().invert().multiply(posed);
}
