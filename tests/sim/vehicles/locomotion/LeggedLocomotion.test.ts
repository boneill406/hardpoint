import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import type { MotionState } from '../../../../src/sim/vehicles/locomotion/Locomotion';
import { LeggedLocomotion } from '../../../../src/sim/vehicles/locomotion/LeggedLocomotion';
import { IDLE_COMMAND } from '../../../../src/sim/vehicles/VehicleCommand';
import type { LeggedLocomotionDef } from '../../../../src/sim/vehicles/VehicleDef';

// Walker spike: twin-stick walking. Def: 4 u/s, 0.8 s to top speed (5 u/s²),
// 0.4 s to stop (10 u/s²), hips turn at up to 2 rad/s with a 0.2 s ramp.
const DEF: LeggedLocomotionDef = {
  kind: 'legged',
  topSpeed: 4,
  accelTime: 0.8,
  stopTime: 0.4,
  turnRate: 2,
  turnAccelTime: 0.2,
};

function walk(move: Vec2 | undefined, seconds: number, start: Partial<MotionState> = {}) {
  const legs = new LeggedLocomotion(DEF);
  let motion: MotionState = {
    heading: 0,
    linearVelocity: Vec2.ZERO,
    angularVelocity: 0,
    ...start,
  };
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks; i++) {
    const v = legs.step({ ...IDLE_COMMAND, ...(move ? { move } : {}) }, motion, TICK_SECONDS);
    motion = {
      heading: motion.heading + v.angular * TICK_SECONDS,
      linearVelocity: v.linear,
      angularVelocity: v.angular,
    };
  }
  return motion;
}

describe('LeggedLocomotion', () => {
  it('walks in the stick direction, reaching top speed after accelTime (heavy)', () => {
    expect(walk(new Vec2(1, 0), 0.4).linearVelocity.length()).toBeCloseTo(2, 6);
    const after = walk(new Vec2(1, 0), 1);
    expect(after.linearVelocity.x).toBeCloseTo(4, 6);
    expect(after.linearVelocity.z).toBeCloseTo(0, 6);
  });

  it('strafes: moves sideways at once, whatever way the hips face', () => {
    const after = walk(new Vec2(1, 0), 0.1, { heading: 0 });
    expect(after.linearVelocity.x).toBeGreaterThan(0.4);
    expect(after.linearVelocity.z).toBeCloseTo(0, 6);
  });

  it('a partial push walks slower', () => {
    expect(walk(new Vec2(0, 0.5), 2).linearVelocity.length()).toBeCloseTo(2, 6);
  });

  it('letting go brakes to a stop over stopTime', () => {
    const moving = { linearVelocity: new Vec2(0, 4) };
    expect(walk(undefined, 0.2, moving).linearVelocity.length()).toBeCloseTo(2, 6);
    expect(walk(undefined, 0.5, moving).linearVelocity.length()).toBe(0);
  });

  it('the hips turn toward the walking direction, never faster than the turn rate', () => {
    const legs = new LeggedLocomotion(DEF);
    const motion = { heading: 0, linearVelocity: Vec2.ZERO, angularVelocity: 2 };
    const v = legs.step({ ...IDLE_COMMAND, move: new Vec2(-1, 0) }, motion, TICK_SECONDS);
    expect(v.angular).toBeGreaterThanOrEqual(-2);
    const after = walk(new Vec2(1, 0), 2);
    expect(after.heading).toBeCloseTo(Math.PI / 2, 2);
  });

  it('with the stick released the hips stop turning', () => {
    const after = walk(undefined, 0.5, { angularVelocity: 2 });
    expect(after.angularVelocity).toBe(0);
  });
});
