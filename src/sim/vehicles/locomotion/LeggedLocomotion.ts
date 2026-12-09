import { angleDelta } from '../../core/angles';
import { approach, clamp } from '../../core/scalar';
import { Vec2 } from '../../core/Vec2';
import type { LeggedLocomotionDef } from '../VehicleDef';
import type { VehicleCommand } from '../VehicleCommand';
import type { Locomotion, LocomotionSnapshot, MotionState, Velocities } from './Locomotion';

/** Below this push the stick counts as released: the hips stop turning. */
const MOVE_DEADZONE = 0.1;
/** How hard the hips steer toward the walking direction (rad/s per rad of error), before the rate cap. */
const TURN_GAIN = 4;

/**
 * Twin-stick walking (walker spike, architecture.md §4's planned
 * `LeggedLocomotion`). The command's `move` is a world direction: velocity
 * eases toward it (heavy: `accelTime` up, `stopTime` down), in any direction,
 * so the walker strafes. The hips turn to face the way it walks, at a capped
 * rate, so the rendered legs' steps can keep up (they plant and re-step; the
 * hips never swivel faster than a step can follow). Aim is the turret's job
 * (the torso), not this.
 *
 * Stateless between ticks; one instance per vehicle all the same, like tracks.
 */
export class LeggedLocomotion implements Locomotion {
  constructor(private readonly def: LeggedLocomotionDef) {}

  step(command: VehicleCommand, motion: MotionState, dt: number): Velocities {
    const move = command.move ?? Vec2.ZERO;
    const push = Math.min(1, move.length());
    const target = push > 0 ? move.normalize().scale(push * this.def.topSpeed) : Vec2.ZERO;
    const linear = approachVector(motion.linearVelocity, target, this.rate(push) * dt);

    let targetTurn = 0;
    if (push >= MOVE_DEADZONE) {
      const error = angleDelta(motion.heading, move.heading());
      targetTurn = clamp(error * TURN_GAIN, -this.def.turnRate, this.def.turnRate);
    }
    const turnRamp = (this.def.turnRate / this.def.turnAccelTime) * dt;
    const angular = approach(motion.angularVelocity, targetTurn, turnRamp);
    return { linear, angular };
  }

  snapshot(): LocomotionSnapshot {
    return {};
  }

  /** Speeding up uses the walk acceleration; letting go of the stick brakes at the stop rate. */
  private rate(push: number): number {
    const { topSpeed, accelTime, stopTime } = this.def;
    return push >= MOVE_DEADZONE ? topSpeed / accelTime : topSpeed / stopTime;
  }
}

/** Moves `from` toward `to` by at most `maxStep` (u/s), as a vector, so direction changes are smooth too. */
function approachVector(from: Vec2, to: Vec2, maxStep: number): Vec2 {
  const gap = to.sub(from);
  const distance = gap.length();
  if (distance <= maxStep || distance === 0) {
    return to;
  }
  return from.add(gap.scale(maxStep / distance));
}
