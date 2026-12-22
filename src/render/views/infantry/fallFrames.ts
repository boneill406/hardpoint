import { Matrix, type Vector3 } from '@babylonjs/core';
import type { FallFrame } from '../../ragdoll/Ragdoll';
import { type Fall, flight, limpPose, type Moment } from './deaths';
import { type FullPose, lowestOf, type Outline, placeOn } from './rig';
import { JOINTS } from './soldierBody';

/** A body at rest lies this far (u) clear of the floor: below it he'd show as if seen through cover. */
export const CLEAR = 0.006;

/** All of him but his gun, which he drops as he dies (`DroppedGun`). */
const BODY = JOINTS.filter((joint) => joint !== 'gun');

/** Where a hand-made fall takes him (world, Babylon axes). */
export interface FallPath {
  readonly fall: Fall;
  readonly moments: readonly Moment[];
  readonly outline: Outline;
  /** Where his feet were as he was hit (a little back from them lying), and the heading he faced. */
  readonly start: Vector3;
  readonly facing: number;
  /** How far (rad) the fall turns him round. */
  readonly turn: number;
  /** The way he is pushed, along the floor (unit). */
  readonly way: Vector3;
  /** How far he slides by the time he lies, to keep clear of cover. */
  readonly slide: Vector3;
}

/**
 * The fall as it was made (P7), moment by moment: his pose, and his figure's
 * root carried along the push, turned round, and raised so his lowest point
 * just clears the floor. A ragdoll follows it while it holds him. The root is
 * worked out only when asked for (it costs the most): once he is let go, only
 * the pose is.
 */
export function fallFrames(path: FallPath): (age: number) => FallFrame {
  const { fall, moments, outline, start, facing, turn, way, slide } = path;
  const settled = moments.at(-1)?.at ?? 0;
  const rootAt = (age: number, pose: FullPose): Matrix => {
    const { along, up } = flight(fall, age);
    const heading = facing + turn * Math.min(1, age / Math.min(0.5, settled * 0.6));
    const slid = slide.scale(Math.min(1, age / Math.max(0.2, settled)));
    const at = start.add(way.scale(along)).add(slid);
    at.y = up + CLEAR - lowestOf(outline, placeOn(outline, pose), BODY);
    return Matrix.RotationY(heading).multiply(Matrix.Translation(at.x, at.y, at.z));
  };
  return (age) => {
    const pose = limpPose(moments, age);
    let root: Matrix | undefined;
    return {
      pose,
      get root(): Matrix {
        root ??= rootAt(age, pose);
        return root;
      },
    };
  };
}
