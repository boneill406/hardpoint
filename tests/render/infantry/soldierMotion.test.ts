import { describe, expect, it } from 'vitest';
import { fallAt, standingAt, stepSoldier } from '../../../src/render/views/infantry/soldierMotion';
import { Vec2 } from '../../../src/sim/core/Vec2';

const FRAME = 1 / 60;

describe('soldierMotion', () => {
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
