import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Matrix, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { type ArmAngles, reachArm, WRIST_BEND } from '../../../src/render/views/infantry/armReach';
import type { ArmSide } from '../../../src/render/views/infantry/heldArms';
import {
  type Angles,
  type FullPose,
  modelRig,
  placeJoints,
} from '../../../src/render/views/infantry/rig';
import { type Joint, JOINTS } from '../../../src/render/views/infantry/soldierBody';
import { parseSoldierModel } from '../../../src/render/views/infantry/soldierModel';

const model = parseSoldierModel(
  JSON.parse(
    readFileSync(join(__dirname, '../../../public/models/soldier.json'), 'utf8'),
  ) as unknown,
);
const rig = modelRig(model.arms);
const SIDES: readonly ArmSide[] = ['left', 'right'];
/** Which way each elbow pointed as the mesh was baked (`fit_soldier.py` GRIP). */
const BAKED_HINTS: Readonly<Record<ArmSide, readonly [number, number, number]>> = {
  left: [-0.1, 0.55, 0.12],
  right: [0.21, 0.58, 0],
};

function v([x, y, z]: readonly [number, number, number]): Vector3 {
  return new Vector3(x, y, z);
}

/** His joints with one arm turned so, every other joint as baked. */
function posed(side: ArmSide, angles: ArmAngles): Map<Joint, Matrix> {
  const pose = Object.fromEntries(JOINTS.map((joint): [Joint, Angles] => [joint, [0, 0, 0]]));
  pose[`arm-${side}`] = angles.arm;
  pose[`forearm-${side}`] = angles.forearm;
  pose[`hand-${side}`] = angles.hand;
  return placeJoints(pose as FullPose, Vector3.Zero(), rig);
}

function at(placed: Map<Joint, Matrix>, joint: Joint): Vector3 {
  return (placed.get(joint) as Matrix).getTranslation();
}

/** Where the arm's fist closes, turned so, on his own rig. */
function fistAt(side: ArmSide, angles: ArmAngles): Vector3 {
  const { fist, wrist } = model.arms[side];
  return Vector3.TransformCoordinates(
    v(fist).subtract(v(wrist)),
    posed(side, angles).get(`hand-${side}`) as Matrix,
  );
}

/** The arm's rest hand: which way its fingers point (along the forearm), its palm, and its knuckles. */
function restHand(side: ArmSide): { fingers: Vector3; palm: Vector3; knuckles: Vector3 } {
  const { elbow, wrist, palm } = model.arms[side];
  const fingers = v(wrist).subtract(v(elbow)).normalize();
  const square = v(palm)
    .subtract(fingers.scale(Vector3.Dot(v(palm), fingers)))
    .normalize();
  return { fingers, palm: square, knuckles: Vector3.Cross(fingers, square).normalize() };
}

/** The arm's baked fist, brought 4 cm in toward his shoulder: in reach however his wrist bends. */
function nearer(side: ArmSide): Vector3 {
  const { fist, shoulder } = model.arms[side];
  const back = v(shoulder).subtract(v(fist)).normalize();
  return v(fist).add(back.scale(0.04));
}

/** A direction turned `angle` (rad) about `axis`. */
function turned(d: Vector3, axis: Vector3, angle: number): Vector3 {
  return Vector3.TransformNormal(d, Matrix.RotationAxis(axis, angle));
}

/** A joint's own turn as the bones take it. */
function turnOf([pitch, yaw, roll]: Angles): Matrix {
  return Matrix.RotationYawPitchRoll(yaw, pitch, roll);
}

describe('reachArm (soldier models M3c)', () => {
  it.each(SIDES)('asked for the %s fist where it was baked, leaves the arm as it is', (side) => {
    const angles = reachArm(model.arms[side], {
      fist: model.arms[side].fist,
      elbow: BAKED_HINTS[side],
    });
    for (const turn of [angles.arm, angles.forearm, angles.hand]) {
      for (const angle of turn) {
        expect(Math.abs(angle), side).toBeLessThan(0.01);
      }
    }
  });

  it.each(SIDES)(
    'closes the %s fist where it is asked, on his own rig, to a millimeter',
    (side) => {
      const rest = v(model.arms[side].fist);
      for (const [dx, dy, dz] of [
        [0, 0, -0.03],
        [0, 0.06, -0.03],
        [0.03, 0, -0.03],
        [-0.04, 0.06, -0.02],
        [0, -0.04, -0.04],
      ] as const) {
        const target = rest.add(new Vector3(dx, dy, dz));
        const angles = reachArm(model.arms[side], {
          fist: [target.x, target.y, target.z],
          elbow: BAKED_HINTS[side],
        });
        expect(
          Vector3.Distance(fistAt(side, angles), target),
          `${side} ${dx} ${dy} ${dz}`,
        ).toBeLessThan(0.0005);
      }
    },
  );

  it.each(SIDES)(
    'bends the %s elbow only about the axis it was baked bending about, the way an elbow bends',
    (side) => {
      const { hinge, shoulder, wrist } = model.arms[side];
      for (const lift of [-0.04, 0, 0.06]) {
        const angles = reachArm(model.arms[side], {
          fist: [wrist[0], wrist[1] + lift, wrist[2]],
          elbow: BAKED_HINTS[side],
        });
        const axis = Vector3.TransformNormal(v(hinge), turnOf(angles.forearm));
        expect(Vector3.Dot(axis, v(hinge)), `${side} ${lift}`).toBeGreaterThan(0.9999);
        // Closer in, it bends more: never straighter than straight, never backward.
        const placed = posed(side, angles);
        const upper = at(placed, `forearm-${side}`).subtract(v(shoulder)).normalize();
        const lower = at(placed, `hand-${side}`)
          .subtract(at(placed, `forearm-${side}`))
          .normalize();
        const bend = Vector3.Dot(Vector3.Cross(upper, lower), v(hinge));
        expect(bend, `${side} ${lift}`).toBeLessThan(0);
      }
    },
  );

  it.each(SIDES)('points the %s elbow out toward its hint', (side) => {
    const { shoulder, fist } = model.arms[side];
    for (const hint of [
      [shoulder[0] * 3, shoulder[1] - 0.2, shoulder[2]],
      [shoulder[0], shoulder[1] - 0.3, shoulder[2] + 0.1],
    ] as const) {
      const angles = reachArm(model.arms[side], { fist, elbow: hint });
      const placed = posed(side, angles);
      const s = v(shoulder);
      const line = at(placed, `hand-${side}`).subtract(s).normalize();
      const offLine = (p: Vector3): Vector3 => {
        const d = p.subtract(s);
        return d.subtract(line.scale(Vector3.Dot(d, line)));
      };
      const out = offLine(at(placed, `forearm-${side}`));
      expect(Vector3.Dot(out.normalize(), offLine(v(hint)).normalize()), side).toBeGreaterThan(
        0.999,
      );
    }
  });

  it.each(SIDES)('turns the %s palm the way it is asked, about the forearm', (side) => {
    const { fist, palm } = model.arms[side];
    for (const want of [
      [0, 1, 0],
      [side === 'left' ? 1 : -1, 0, 0],
      [0, -0.3, 1],
    ] as const) {
      const angles = reachArm(model.arms[side], { fist, elbow: BAKED_HINTS[side], palm: want });
      const placed = posed(side, angles);
      const forearm = at(placed, `hand-${side}`)
        .subtract(at(placed, `forearm-${side}`))
        .normalize();
      const across = (d: Vector3): Vector3 =>
        d.subtract(forearm.scale(Vector3.Dot(d, forearm))).normalize();
      const turned = Vector3.TransformNormal(v(palm), placed.get(`hand-${side}`) as Matrix);
      expect(
        Vector3.Dot(across(turned), across(v(want))),
        `${side} ${want.join()}`,
      ).toBeGreaterThan(0.999);
    }
  });

  it.each(SIDES)(
    'lays the %s hand’s knuckles along what it closes round, its fist still where asked',
    (side) => {
      const fist = nearer(side);
      const hand = restHand(side);
      // A grip 20° off his knuckles' baked line, sideways and back: within a wrist's bend.
      for (const [axis, angle] of [
        [hand.palm, 0.35],
        [hand.palm, -0.35],
        [hand.knuckles, 0.3],
      ] as const) {
        const wraps = turned(hand.knuckles, axis, angle);
        const want = turned(hand.palm, axis, angle);
        const angles = reachArm(model.arms[side], {
          fist: [fist.x, fist.y, fist.z],
          elbow: BAKED_HINTS[side],
          palm: [want.x, want.y, want.z],
          wraps: [wraps.x, wraps.y, wraps.z],
        });
        const placed = posed(side, angles).get(`hand-${side}`) as Matrix;
        const knuckles = Vector3.TransformNormal(hand.knuckles, placed);
        const palm = Vector3.TransformNormal(hand.palm, placed);
        const label = `${side} ${angle}`;
        expect(Math.abs(Vector3.Dot(knuckles, wraps)), label).toBeGreaterThan(0.999);
        expect(Vector3.Dot(palm, want), label).toBeGreaterThan(0.999);
        expect(Vector3.Distance(fistAt(side, angles), fist), label).toBeLessThan(0.0005);
      }
    },
  );

  it.each(SIDES)('bends the %s wrist no further than a wrist bends', (side) => {
    const fist = nearer(side);
    const hand = restHand(side);
    // His knuckles asked to lie 60° off their baked line, sideways: past a wrist's bend.
    const wraps = turned(hand.knuckles, hand.palm, 1.05);
    const angles = reachArm(model.arms[side], {
      fist: [fist.x, fist.y, fist.z],
      elbow: BAKED_HINTS[side],
      wraps: [wraps.x, wraps.y, wraps.z],
    });
    const placed = posed(side, angles);
    const forearm = at(placed, `hand-${side}`)
      .subtract(at(placed, `forearm-${side}`))
      .normalize();
    const fingers = Vector3.TransformNormal(hand.fingers, placed.get(`hand-${side}`) as Matrix);
    const bend = Math.acos(Math.min(1, Vector3.Dot(forearm, fingers)));
    expect(bend, side).toBeLessThan(WRIST_BEND + 0.01);
    expect(bend, side).toBeGreaterThan(WRIST_BEND - 0.01);
    expect(Vector3.Distance(fistAt(side, angles), fist), side).toBeLessThan(0.0005);
  });

  it.each(SIDES)(
    'out of reach, stretches the %s arm nearly straight toward the place and stops short',
    (side) => {
      const { shoulder, fist } = model.arms[side];
      const target: [number, number, number] = [shoulder[0], shoulder[1], shoulder[2] + 1];
      const angles = reachArm(model.arms[side], { fist: target, elbow: BAKED_HINTS[side] });
      const placed = posed(side, angles);
      const upper = at(placed, `forearm-${side}`).subtract(v(shoulder)).normalize();
      const lower = at(placed, `hand-${side}`)
        .subtract(at(placed, `forearm-${side}`))
        .normalize();
      // Within 15°: kept a millimeter inside his reach, so it can still bend toward a nearer place.
      expect(Vector3.Dot(upper, lower), side).toBeGreaterThan(Math.cos((15 * Math.PI) / 180));
      const reached = fistAt(side, angles);
      expect(Vector3.Distance(reached, v(target)), side).toBeLessThan(
        Vector3.Distance(v(fist), v(target)),
      );
    },
  );
});
