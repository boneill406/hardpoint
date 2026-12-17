import { describe, expect, it } from 'vitest';
import {
  fallAt,
  legAngles,
  standingAt,
  stepSoldier,
  type SoldierPose,
} from '../../../src/render/views/infantry/soldierMotion';
import { Vec2 } from '../../../src/sim/core/Vec2';

const FRAME = 1 / 60;

describe('soldierMotion', () => {
  it('jumping clear of a tank, he leaves the ground headfirst and lands flat where he fell', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    let place = Vec2.ZERO;
    let highest = 0;
    for (let speed = 5.5; speed > 0; speed -= 10 * FRAME) {
      place = place.add(new Vec2(speed * FRAME, 0));
      pose = stepSoldier(pose, place, 0, true, FRAME);
      highest = Math.max(highest, pose.lift);
    }
    expect(highest).toBeGreaterThan(0.2);
    for (let i = 0; i < 30; i++) pose = stepSoldier(pose, place, 0, true, FRAME);
    expect(pose.lift).toBeLessThan(0.01);
    expect(pose.prone).toBeGreaterThan(0.95);
    expect(pose.heading).toBeGreaterThan(1.2);
  });

  it('swings his legs while he walks and stops when he does', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    let place = Vec2.ZERO;
    for (let i = 0; i < 60; i++) {
      place = place.add(new Vec2(0, 2.5 * FRAME));
      pose = stepSoldier(pose, place, 0, false, FRAME);
    }
    expect(pose.position).toEqual(place);
    expect(pose.effort).toBeGreaterThan(0.8);
    for (let i = 0; i < 60; i++) pose = stepSoldier(pose, place, 0, false, FRAME);
    expect(pose.effort).toBeLessThan(0.05);
  });

  it('pinned, he drops within half a second, and gets up again after', () => {
    let pose = standingAt(Vec2.ZERO, 0);
    for (let i = 0; i < 30; i++) pose = stepSoldier(pose, Vec2.ZERO, 0, true, FRAME);
    expect(pose.prone).toBeGreaterThan(0.9);
    for (let i = 0; i < 40; i++) pose = stepSoldier(pose, Vec2.ZERO, 0, false, FRAME);
    expect(pose.prone).toBeLessThan(0.1);
  });

  it('a fallen soldier goes down, lies there, fades and is gone', () => {
    expect(fallAt(0)).toEqual({ tip: 0, opacity: 1 });
    expect(fallAt(1)?.tip).toBeCloseTo(Math.PI / 2);
    expect(fallAt(1.8)?.opacity).toBeLessThan(1);
    expect(fallAt(5)).toBeUndefined();
  });
});

describe('legs', () => {
  const HIP = 0.46;
  const THIGH = 0.22;
  const SOLE = 0.24;
  /** Toe and heel, ahead of and behind the ankle. */
  const ENDS = [0.106, -0.05];

  /** The lowest point of a foot off the floor (u), hips at `HIP`; the figure is lifted by 0.022. */
  function footHeight(hip: number, knee: number): number {
    const shin = hip + knee;
    const ends = ENDS.map((z) => -SOLE * Math.cos(shin) - z * Math.sin(shin));
    return HIP - THIGH * Math.cos(hip) + Math.min(...ends);
  }

  it('never push a boot into the floor, standing or at any point of a stride', () => {
    for (let stride = 0; stride < 2 * Math.PI; stride += 0.1) {
      for (const effort of [0, 0.5, 1]) {
        for (const side of [-1, 1] as const) {
          const { hip, knee } = legAngles({ stride, effort, prone: 0 }, side);
          expect(footHeight(hip, knee)).toBeGreaterThan(-0.022);
        }
      }
    }
  });

  it('swing opposite ways at a run, and lie straight when he is flat on the ground', () => {
    const pose = { stride: Math.PI / 2, effort: 1, prone: 0 };
    expect(legAngles(pose, -1).hip).toBeLessThan(0);
    expect(legAngles(pose, 1).hip).toBeGreaterThan(0);
    expect(legAngles({ ...pose, prone: 1 }, 1).hip).toBeCloseTo(0);
  });

  it('turn to the way he walks while his chest faces his aim, and step back when he retreats', () => {
    const after = (way: Vec2): SoldierPose => {
      let pose = standingAt(Vec2.ZERO, 0);
      for (let i = 1; i <= 60; i++) pose = stepSoldier(pose, way.scale(i / 30), 0, false, 1 / 60);
      return pose;
    };
    expect(after(new Vec2(1, 0)).hips).toBeCloseTo(Math.PI / 2, 1);
    const back = after(new Vec2(0, -1));
    expect(back.hips).toBeCloseTo(0, 1);
    expect(back.stride).toBeLessThan(0);
  });
});
