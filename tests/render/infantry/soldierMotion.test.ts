import { describe, expect, it } from 'vitest';
import {
  shootsKneeling,
  standingAt,
  stepSoldier,
  type SoldierPose,
} from '../../../src/render/views/infantry/soldierMotion';
import { bodyJoints } from '../../../src/render/views/infantry/bodyJoints';
import { legJoints, reachOf, strideLength } from '../../../src/render/views/infantry/gait';
import { HIP, LEG } from '../../../src/render/views/infantry/soldierBody';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';
import { Vec2 } from '../../../src/sim/core/Vec2';

const FRAME = 1 / 60;

describe('soldierMotion', () => {
  it('jumping clear of a tank, he leaves the ground headfirst and lands flat where he fell', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    let place = Vec2.ZERO;
    let highest = 0;
    for (let speed = 5.5; speed > 0; speed -= 10 * FRAME) {
      place = place.add(new Vec2(speed * FRAME, 0));
      pose = stepSoldier(pose, place, 0, true, false, FRAME);
      highest = Math.max(highest, pose.lift);
    }
    expect(highest).toBeGreaterThan(0.2);
    for (let i = 0; i < 30; i++) pose = stepSoldier(pose, place, 0, true, false, FRAME);
    expect(pose.lift).toBeLessThan(0.01);
    expect(pose.prone).toBeGreaterThan(0.95);
    expect(pose.heading).toBeGreaterThan(1.2);
  });

  it('swings his legs while he walks and stops when he does', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    let place = Vec2.ZERO;
    for (let i = 0; i < 60; i++) {
      place = place.add(new Vec2(0, 2.5 * FRAME));
      pose = stepSoldier(pose, place, 0, false, false, FRAME);
    }
    expect(pose.position).toEqual(place);
    expect(pose.speed).toBeGreaterThan(2);
    for (let i = 0; i < 60; i++) pose = stepSoldier(pose, place, 0, false, false, FRAME);
    expect(pose.speed).toBeLessThan(0.1);
  });

  it('pinned, he drops within half a second, and gets up again after', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    for (let i = 0; i < 30; i++) pose = stepSoldier(pose, Vec2.ZERO, 0, true, false, FRAME);
    expect(pose.prone).toBeGreaterThan(0.9);
    for (let i = 0; i < 40; i++) pose = stepSoldier(pose, Vec2.ZERO, 0, false, false, FRAME);
    expect(pose.prone).toBeLessThan(0.1);
  });
});

describe('legs', () => {
  const at = (stride: number, speed: number, crouch = 0): SoldierPose => ({
    ...standingAt(Vec2.ZERO, 0),
    stride,
    speed,
    crouch,
  });

  it('never push a boot into the floor, at any point of a stride', () => {
    for (let stride = 0; stride < 2 * Math.PI; stride += 0.1) {
      for (const speed of [0, 0.5, 1.5, 2.8]) {
        for (const crouch of [0, 0.5, 1]) {
          const { height, legs } = bodyJoints(at(stride, speed, crouch), 'rifle');
          const lowest = Math.max(...legs.map((leg) => reachOf(leg, LEG)));
          expect(HIP.height + height - lowest).toBeGreaterThan(0);
        }
      }
    }
  });

  it.each([1, 2.8])('keep a planted foot where it stands at %s u/s', (speed) => {
    // While the left foot is flat on the ground, his hips pass over it by as much as he travels.
    const ankle = (turn: number): number => {
      const { hip, knee } = legJoints(turn * 2 * Math.PI, speed, 0, -1);
      return -LEG.thigh * Math.sin(hip) - LEG.shin * Math.sin(hip + knee);
    };
    const [from, to] = speed > 2 ? [0.05, 0.28] : [0.08, 0.5];
    const travelled = (to - from) * strideLength(speed);
    expect(ankle(from) - ankle(to)).toBeGreaterThan(travelled * 0.75);
    expect(ankle(from) - ankle(to)).toBeLessThan(travelled * 1.25);
  });

  it('carry him lower on one knee, and the gun with him', () => {
    const standing = bodyJoints(at(0, 0), 'rifle');
    const kneeling = bodyJoints(at(0, 0, 1), 'rifle');
    expect(kneeling.height).toBeLessThan(standing.height - 0.1);
    expect(kneeling.gunDrop).toBeGreaterThan(0.1);
  });

  it('turn to the way he walks while his chest faces his aim, and step back when he retreats', () => {
    const after = (way: Vec2): SoldierPose => {
      let pose = standingAt(Vec2.ZERO, 0);
      for (let i = 1; i <= 60; i++)
        pose = stepSoldier(pose, way.scale(i / 30), 0, false, false, 1 / 60);
      return pose;
    };
    expect(after(new Vec2(1, 0)).hips).toBeCloseTo(Math.PI / 2, 1);
    const back = after(new Vec2(0, -1));
    expect(back.hips).toBeCloseTo(0, 1);
    expect(back.stride).toBeLessThan(0);
  });

  const stopped = (kit: SoldierKit): SoldierPose => {
    let pose = standingAt(Vec2.ZERO, 0);
    for (let i = 0; i < 90; i++) {
      pose = stepSoldier(pose, Vec2.ZERO, 0, false, shootsKneeling(kit), FRAME);
    }
    return pose;
  };

  it.each(['rifle', 'sergeant', 'flamer'] as const)(
    'keep a %s on his feet when he stops',
    (kit) => {
      expect(stopped(kit).crouch).toBe(0);
    },
  );

  it.each(['machine-gun', 'rocket'] as const)(
    'take a %s man down on one knee when he stops, and up again to run',
    (kit) => {
      let pose = stopped(kit);
      expect(pose.crouch).toBeGreaterThan(0.9);
      for (let i = 1; i <= 40; i++) {
        pose = stepSoldier(pose, new Vec2(0, 2.8 * FRAME * i), 0, false, true, FRAME);
      }
      expect(pose.crouch).toBeLessThan(0.1);
    },
  );
});
