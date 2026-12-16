import { approach, clamp } from '../../core/scalar';
import { Vec2 } from '../../core/Vec2';
import type { TrackedLocomotionDef } from '../VehicleDef';
import type { VehicleCommand } from '../VehicleCommand';
import { Drivetrain } from './Drivetrain';
import type { Locomotion, LocomotionSnapshot, MotionState, Velocities } from './Locomotion';

/**
 * Tank-style driving: throttle along the hull, turn in place or while moving
 * (GDD §3, M2 plan D1/D3).
 *
 * Traction-limited: each tick, velocity only moves *toward* the commanded
 * velocity, by at most what the engine (forward/back), brakes, or track grip
 * (sideways) can change in one tick. That gives the acceleration ramp, and once
 * physics adds contacts it means a stronger tank out-pushes a weaker one: each
 * tank can only fight back as hard as its own limits allow.
 * `Drivetrain` handles the throttle and the gearbox.
 */
export class TrackedLocomotion implements Locomotion {
  private readonly drivetrain: Drivetrain;

  constructor(private readonly def: TrackedLocomotionDef) {
    this.drivetrain = new Drivetrain(def);
  }

  step(command: VehicleCommand, motion: MotionState, dt: number): Velocities {
    const forward = Vec2.fromHeading(motion.heading);
    const right = forward.rotate(Math.PI / 2);

    const newForward = this.drivetrain.step(
      command.throttle,
      motion.linearVelocity.dot(forward),
      dt,
    );

    // Tracks resist sliding sideways (from turning, or being shoved), up to their grip.
    const sideSpeed = motion.linearVelocity.dot(right);
    const newSide = approach(sideSpeed, 0, this.def.grip * dt);

    const targetTurn = clamp(command.turn, -1, 1) * this.def.turnRate;
    const turnRamp = (this.def.turnRate / this.def.turnAccelTime) * dt;
    const newAngular = approach(motion.angularVelocity, targetTurn, turnRamp);

    return {
      linear: forward.scale(newForward).add(right.scale(newSide)),
      angular: newAngular,
    };
  }

  snapshot(): LocomotionSnapshot {
    return this.drivetrain.snapshot();
  }
}
