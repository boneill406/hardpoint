import { NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { afterAll, describe, expect, it } from 'vitest';
import { momentsOf } from '../../../src/render/views/infantry/deaths';
import {
  deg,
  FACE_DOWN,
  ON_HIS_FACE,
  SPRAWLED,
} from '../../../src/render/views/infantry/fallPoses';
import { layOut, limpArms } from '../../../src/render/views/infantry/layOut';
import {
  lowestOf,
  outlineOf,
  placeJoints,
  type Angles,
  type FullPose,
  type LimpPose,
} from '../../../src/render/views/infantry/rig';
import { buildSoldier, type Joint, JOINTS } from '../../../src/render/views/infantry/soldierBody';

const scene = new Scene(new NullEngine());
const mesh = buildSoldier(scene, 'insurgent', 'rifle');
const outline = outlineOf(
  mesh.getVerticesData(VertexBuffer.PositionKind) ?? [],
  mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [],
);
afterAll(() => scene.dispose());

const BODY = JOINTS.filter((joint) => joint !== 'gun');

/** `pose` with every joint it leaves out straight; `mirrored` swaps left and right, as half the falls do. */
function full(pose: LimpPose, mirrored = false): FullPose {
  const level: Angles = [0, 0, 0];
  const straight = Object.fromEntries(JOINTS.map((joint) => [joint, level])) as Record<
    Joint,
    Angles
  >;
  const end = momentsOf({ name: 'test', frames: [{ at: 1, pose }] }, straight, mirrored).at(-1);
  return end?.pose ?? straight;
}

/** How high (u) above the lowest point of him his chest's lowest point and his shoulders are. */
function measure(pose: FullPose): { chest: number; shoulders: number } {
  const placed = placeJoints(pose);
  const low = lowestOf(outline, placed, BODY);
  const height = (joint: Joint): number => (placed.get(joint)?.getTranslation().y ?? 0) - low;
  return {
    chest: lowestOf(outline, placed, ['chest']) - low,
    shoulders: Math.max(height('arm-left'), height('arm-right')),
  };
}

/** Lying flat on his face, arms out to his sides: how high his shoulders are then. */
const FLAT = measure(
  full({ body: deg(90), head: deg(0, 70), 'arm-left': deg(0, 90), 'arm-right': deg(0, 90) }),
).shoulders;

describe('a dead man face down lies flat (Brendan, 2026-12-18)', () => {
  it.each([
    ['on his face', ON_HIS_FACE],
    ['face down', FACE_DOWN],
    ['sprawled', SPRAWLED],
  ] as const)(
    '%s, mirrored or not, any man: chest on the floor, shoulders as low as lying flat',
    (_name, pose) => {
      for (const mirrored of [false, true]) {
        for (let seed = 0; seed < 12; seed++) {
          const laid = layOut(limpArms(full(pose, mirrored), outline), outline, seed);
          const { chest, shoulders } = measure(laid);
          const label = `mirrored ${String(mirrored)}, seed ${String(seed)}`;
          expect(chest, label).toBeLessThan(0.01);
          expect(shoulders, label).toBeLessThan(FLAT + 0.03);
        }
      }
    },
  );

  it('an arm under his chest is moved out from under it, so the chest lies on the floor', () => {
    // On his face with his chest straight and an arm bent under him (the old pose's arm).
    const propped = full({ ...ON_HIS_FACE, 'arm-left': deg(-60, -75, 3) });
    expect(measure(propped).chest).toBeGreaterThan(0.1);
    expect(measure(limpArms(propped, outline)).chest).toBeLessThan(0.01);
  });
});
