import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { launch, partFrame } from '../../src/render/views/wreck/looseParts';
import {
  hullJolt,
  hullPose,
  turretSettle,
  WRECK_MOTION,
} from '../../src/render/views/wreck/wreckMotion';

const g = WRECK_MOTION.gravity;

describe('hull jolt', () => {
  it('a knocked-out hull never hops', () => {
    for (const t of [0, 0.1, 0.3, 1]) {
      expect(hullJolt('knockedOut', t).lift).toBe(0);
    }
  });

  it('blown apart, it hops as high as its def and is down again within a second', () => {
    const peak = Math.sqrt((2 * WRECK_MOTION.hop.blownApart) / g);
    expect(hullJolt('blownApart', peak).lift).toBeCloseTo(WRECK_MOTION.hop.blownApart);
    expect(hullJolt('blownApart', 1).lift).toBe(0);
    expect(hullJolt('brewedUp', peak).lift).toBeLessThan(hullJolt('blownApart', peak).lift);
  });

  it('bounces once, lower, after it first comes down', () => {
    const first = 2 * Math.sqrt((2 * WRECK_MOTION.hop.blownApart) / g);
    const bounce = hullJolt('blownApart', first + 0.05).lift;
    expect(bounce).toBeGreaterThan(0);
    expect(bounce).toBeLessThan(WRECK_MOTION.hop.blownApart * 0.2);
  });

  it('tips its far side from the blast up, and its near edge stays on the floor', () => {
    const away: [number, number] = [1, 0];
    const pose = hullPose('blownApart', 0.15, away, 1);
    const far = Vector3.TransformCoordinates(new Vector3(1, 0, 0), pose);
    const near = Vector3.TransformCoordinates(new Vector3(-1, 0, 0), pose);
    expect(far.y).toBeGreaterThan(near.y);
    expect(near.y).toBeGreaterThanOrEqual(-1e-6);
  });

  it('at rest, the hull is where it was baked', () => {
    const pose = hullPose('blownApart', 5, [0, 1], 1);
    expect(pose.equalsWithEpsilon(Matrix.Identity(), 1e-9)).toBe(true);
  });
});

describe('loose parts', () => {
  const cube = (center: Vector3, turn: Quaternion): number[] => {
    const corners: number[] = [];
    const place = Matrix.Compose(new Vector3(0.4, 0.1, 0.2), turn, center);
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) {
          const p = Vector3.TransformCoordinates(new Vector3(x, y, z), place);
          corners.push(p.x, p.y, p.z);
        }
      }
    }
    return corners;
  };

  it('frames a part lying at an angle in its own tight box', () => {
    const turn = Quaternion.RotationYawPitchRoll(0.7, 0.3, -0.4);
    const positions = cube(new Vector3(2, 0.1, -1), turn);
    const frame = partFrame(positions, [0, 1, 2, 3, 4, 5, 6, 7], turn);
    expect(frame.half.x).toBeCloseTo(0.4);
    expect(frame.half.y).toBeCloseTo(0.1);
    expect(frame.half.z).toBeCloseTo(0.2);
    expect(
      frame.baked
        .getTranslation()
        .subtract(new Vector3(2, 0.1, -1))
        .length(),
    ).toBeCloseTo(0);
  });

  it('unplacing then placing a vertex as baked leaves it where it was', () => {
    const turn = Quaternion.RotationYawPitchRoll(-1.2, 0.5, 0.2);
    const positions = cube(new Vector3(-0.5, 0.3, 0.8), turn);
    const frame = partFrame(positions, [0, 1, 2, 3, 4, 5, 6, 7], turn);
    const vertex = new Vector3(positions[3], positions[4], positions[5]);
    const back = Vector3.TransformCoordinates(vertex, frame.unplace.multiply(frame.baked));
    expect(back.subtract(vertex).length()).toBeCloseTo(0);
  });

  it('a throw comes down where it was laid, turned as it was laid', () => {
    const from = Matrix.Compose(Vector3.One(), Quaternion.Identity(), new Vector3(0, 0.9, 0));
    const turn = Quaternion.RotationYawPitchRoll(0.4, Math.PI, 0.2);
    const to = Matrix.Compose(Vector3.One(), turn, new Vector3(2.5, 0.2, -1));
    const { velocity, spin, seconds } = launch(from, to, 4, g);
    const t = seconds;
    const x = velocity.x * t;
    const y = 0.9 + velocity.y * t - (g * t * t) / 2;
    const z = velocity.z * t;
    expect(x).toBeCloseTo(2.5);
    expect(y).toBeCloseTo(0.2);
    expect(z).toBeCloseTo(-1);
    const angle = spin.length() * t;
    const spun = Quaternion.RotationAxis(spin.normalizeToNew(), angle);
    const landed = spun.multiply(Quaternion.Identity());
    expect(Math.abs(Quaternion.Dot(landed, turn))).toBeCloseTo(1);
  });

  it('a turret left on comes round from where it pointed, easing out, and stops', () => {
    for (const degree of ['knockedOut', 'brewedUp', 'blownApart'] as const) {
      const done = WRECK_MOTION.turretSettle[degree];
      expect(turretSettle(degree, 0)).toBe(0);
      expect(turretSettle(degree, done / 2)).toBeGreaterThan(0.5);
      expect(turretSettle(degree, done)).toBe(1);
      expect(turretSettle(degree, done * 3)).toBe(1);
    }
    expect(WRECK_MOTION.turretSettle.knockedOut).toBeGreaterThan(
      WRECK_MOTION.turretSettle.brewedUp,
    );
  });
});
