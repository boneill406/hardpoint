import { Matrix, Vector3 } from '@babylonjs/core';
import { CHEST, HIP, type Joint, JOINTS, KNEE, NECK, SHIN, SHOULDER } from './soldierBody';

/** A joint's angles (rad): pitch forward, yaw right, roll. */
export type Angles = readonly [pitch: number, yaw: number, roll: number];
/** Joints left out hang straight. */
export type LimpPose = Partial<Record<Joint, Angles>>;

/** Each joint's parent, and where it sits against it (u) when he stands straight. */
export const RIG: Readonly<
  Record<Joint, { readonly on?: Joint; readonly at: readonly [number, number, number] }>
> = {
  body: { at: [0, 0, 0] },
  pelvis: { on: 'body', at: [0, HIP.height, 0] },
  chest: { on: 'pelvis', at: [0, 0, 0] },
  arms: { on: 'chest', at: [0, CHEST - HIP.height, 0] },
  head: { on: 'chest', at: [0, NECK - HIP.height, 0] },
  'thigh-left': { on: 'pelvis', at: [-HIP.apart, 0, 0] },
  'shin-left': { on: 'thigh-left', at: [0, -KNEE, 0] },
  'foot-left': { on: 'shin-left', at: [0, -SHIN, 0] },
  'thigh-right': { on: 'pelvis', at: [HIP.apart, 0, 0] },
  'shin-right': { on: 'thigh-right', at: [0, -KNEE, 0] },
  'foot-right': { on: 'shin-right', at: [0, -SHIN, 0] },
  'arm-left': { on: 'arms', at: [-SHOULDER.apart, SHOULDER.height - CHEST, 0] },
  'arm-right': { on: 'arms', at: [SHOULDER.apart, SHOULDER.height - CHEST, 0] },
  gun: { on: 'arms', at: [0, 0, 0] },
};

export type FullPose = Readonly<Record<Joint, Angles>>;

/** Where every joint is and how it is turned, in the figure's own space; `at` is where his feet's level is. */
export function placeJoints(pose: FullPose, at: Vector3 = Vector3.Zero()): Map<Joint, Matrix> {
  const placed = new Map<Joint, Matrix>();
  for (const joint of JOINTS) {
    const { on, at: offset } = RIG[joint];
    const [pitch, yaw, roll] = pose[joint];
    const own = Matrix.RotationYawPitchRoll(yaw, pitch, roll);
    own.setTranslation(joint === 'body' ? at : new Vector3(...offset));
    const parent = on === undefined ? undefined : placed.get(on);
    placed.set(joint, parent === undefined ? own : own.multiply(parent));
  }
  return placed;
}

/** The points of each joint's part that stick out furthest, standing straight, from the joint. */
export type Outline = ReadonlyMap<Joint, readonly Vector3[]>;

/** Enough directions that a part's lowest point is found to within a few millimeters however it is turned. */
const DIRECTIONS: readonly Vector3[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1].flatMap((z) => (x === 0 && y === 0 && z === 0 ? [] : [new Vector3(x, y, z)])),
  ),
);

/** `positions` and `joints` as the mesh holds them: three numbers and four joint indices a vertex. */
export function outlineOf(positions: ArrayLike<number>, joints: ArrayLike<number>): Outline {
  const origins = placeJoints(STRAIGHT_UP);
  const parts = new Map<Joint, Vector3[]>();
  for (let v = 0; v * 3 < positions.length; v++) {
    const joint = JOINTS[joints[v * 4] ?? 0];
    const origin = joint && origins.get(joint)?.getTranslation();
    if (joint === undefined || origin === undefined) {
      continue;
    }
    const point = new Vector3(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    const part = parts.get(joint) ?? [];
    part.push(point.subtract(origin));
    parts.set(joint, part);
  }
  return new Map([...parts].map(([joint, points]) => [joint, extremes(points)]));
}

/** How low `parts` of him reach (u), over the level his feet stand on. */
export function lowestOf(
  outline: Outline,
  placed: ReadonlyMap<Joint, Matrix>,
  parts: readonly Joint[],
): number {
  let low = Number.POSITIVE_INFINITY;
  for (const joint of parts) {
    const m = placed.get(joint)?.m;
    if (m === undefined) {
      continue;
    }
    for (const { x, y, z } of outline.get(joint) ?? []) {
      low = Math.min(low, x * (m[1] ?? 0) + y * (m[5] ?? 0) + z * (m[9] ?? 0) + (m[13] ?? 0));
    }
  }
  return low;
}

const STRAIGHT_UP = Object.fromEntries(
  JOINTS.map((joint): [Joint, Angles] => [joint, [0, 0, 0]]),
) as FullPose;

function extremes(points: readonly Vector3[]): Vector3[] {
  const found = new Set<Vector3>();
  for (const direction of DIRECTIONS) {
    let best: Vector3 | undefined;
    let reach = Number.NEGATIVE_INFINITY;
    for (const point of points) {
      const out = Vector3.Dot(point, direction);
      if (out > reach) {
        reach = out;
        best = point;
      }
    }
    if (best !== undefined) {
      found.add(best);
    }
  }
  return [...found];
}
