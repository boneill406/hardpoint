import { NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { chooseFall, limpPose, momentsOf } from '../../../src/render/views/infantry/deaths';
import { layOut } from '../../../src/render/views/infantry/layOut';
import { LooseBody } from '../../../src/render/views/infantry/LooseBody';
import {
  type Angles,
  type FullPose,
  lowestOf,
  type Outline,
  outlineOf,
  placeJoints,
} from '../../../src/render/views/infantry/rig';
import { buildSoldier, JOINTS, type Joint } from '../../../src/render/views/infantry/soldierBody';

const STANDING = Object.fromEntries(
  JOINTS.map((joint): [Joint, Angles] => [joint, [0, 0, 0]]),
) as FullPose;

function riflemanOutline(): Outline {
  const scene = new Scene(new NullEngine());
  const mesh = buildSoldier(scene, 'insurgent', 'rifle');
  const outline = outlineOf(
    mesh.getVerticesData(VertexBuffer.PositionKind) ?? [],
    mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [],
  );
  scene.dispose();
  return outline;
}

const OUTLINE = riflemanOutline();
const SHOT = { cause: 'shot', push: Math.PI, seed: 0 } as const;

/** The furthest any joint is from `target` (rad). */
function apart(pose: FullPose, target: FullPose): number {
  return Math.max(
    ...JOINTS.flatMap((joint) =>
      ([0, 1, 2] as const).map((axis) => Math.abs(pose[joint][axis] - target[joint][axis])),
    ),
  );
}

describe('LooseBody', () => {
  const moments = momentsOf(chooseFall(SHOT, 0, false), STANDING, false);

  it('limbs trail behind the fall and swing past it, but never far, and come to rest on it', () => {
    const body = new LooseBody(STANDING, OUTLINE, 'shot', 3);
    let furthest = 0;
    let last = STANDING;
    for (let frame = 1; frame <= 120; frame++) {
      const target = limpPose(moments, frame / 60);
      last = body.follow(target, 1 / 60);
      furthest = Math.max(furthest, apart(last, target));
    }
    expect(furthest).toBeGreaterThan(0.2);
    expect(furthest).toBeLessThanOrEqual(0.8 + 1e-6);
    expect(apart(last, limpPose(moments, 2))).toBeLessThan(0.03);
  });

  it('no limb swings into the floor the fall rests on', () => {
    const body = new LooseBody(STANDING, OUTLINE, 'shot', 5);
    for (let frame = 1; frame <= 90; frame++) {
      const target = limpPose(moments, frame / 60);
      const pose = body.follow(target, 1 / 60);
      const floor = lowestOf(OUTLINE, placeJoints(target), JOINTS);
      const low = lowestOf(OUTLINE, placeJoints(pose), JOINTS);
      expect(low, `frame ${String(frame)}`).toBeGreaterThan(floor - 0.03);
    }
  });
});

describe('layOut', () => {
  it('two men lie differently after the same fall, each still on the floor', () => {
    const made = momentsOf(chooseFall(SHOT, 0, false), STANDING, false).at(-1)?.pose ?? STANDING;
    const one = layOut(made, OUTLINE, 1);
    const two = layOut(made, OUTLINE, 2);
    expect(apart(one, two)).toBeGreaterThan(0.1);
    const low = (pose: FullPose): number => lowestOf(OUTLINE, placeJoints(pose), JOINTS);
    expect(low(one)).toBeCloseTo(low(made), 1);
    expect(low(two)).toBeCloseTo(low(made), 1);
  });
});
