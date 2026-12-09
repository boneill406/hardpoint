import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { Knockback } from '../../../src/sim/vehicles/Knockback';

const DT = 1 / 60;

/** Total distance (u) a push travels before it stops. */
function slide(knockback: Knockback): number {
  let distance = 0;
  for (let i = 0; i < 600; i++) {
    distance += knockback.step(DT).length() * DT;
  }
  return distance;
}

describe('Knockback', () => {
  it('pushes nothing until shoved', () => {
    const knockback = new Knockback();
    expect(knockback.step(DT)).toEqual(Vec2.ZERO);
  });

  it('a shove starts at full speed and slows at a fixed rate until it stops', () => {
    const knockback = new Knockback();
    knockback.shove(new Vec2(0, 6), 12); // stops after 0.5 s
    expect(knockback.step(DT).z).toBeCloseTo(6, 9);
    for (let i = 1; i < 15; i++) knockback.step(DT); // 0.25 s in
    expect(knockback.step(DT).z).toBeCloseTo(3, 9);
    for (let i = 16; i < 31; i++) knockback.step(DT);
    expect(knockback.step(DT)).toEqual(Vec2.ZERO);
  });

  it('half the speed (twice the mass) slides a quarter as far', () => {
    const fast = new Knockback();
    fast.shove(new Vec2(4, 0), 15);
    const slow = new Knockback();
    slow.shove(new Vec2(2, 0), 15);
    // v² / 2a, plus the half-tick the stepping adds.
    expect(slide(fast)).toBeCloseTo(16 / 30, 1);
    expect(slide(slow)).toBeCloseTo(4 / 30, 1);
  });

  it('a second shove adds to what is left of the first', () => {
    const knockback = new Knockback();
    knockback.shove(new Vec2(4, 0), 8);
    for (let i = 0; i < 15; i++) knockback.step(DT); // 0.25 s × 8 = 2 lost: 2 left
    knockback.shove(new Vec2(0, 3), 8);
    const push = knockback.step(DT);
    expect(push.x).toBeCloseTo(2, 9);
    expect(push.z).toBeCloseTo(3, 9);
  });

  it("the vehicle's own motion is its velocity without last tick's push", () => {
    const knockback = new Knockback();
    knockback.shove(new Vec2(0, 4), 1);
    knockback.step(DT); // 4 u/s sent to physics on top of the vehicle's own 2 u/s sideways
    expect(knockback.ownMotion(new Vec2(2, 4))).toEqual(new Vec2(2, 0));
  });

  it('a push lost against a wall is not taken off the own motion', () => {
    const knockback = new Knockback();
    knockback.shove(new Vec2(0, 4), 1);
    knockback.step(DT);
    // Physics stopped it dead: nothing of the push remains, and the own motion isn't made negative.
    expect(knockback.ownMotion(Vec2.ZERO)).toEqual(Vec2.ZERO);
    // Partly stopped: only what remains is removed.
    expect(knockback.ownMotion(new Vec2(0, 1.5))).toEqual(Vec2.ZERO);
  });
});
