import { approach, clamp } from '../../core/scalar';
import { Vec2 } from '../../core/Vec2';
import type { WheeledLocomotionDef } from '../VehicleDef';
import type { VehicleCommand } from '../VehicleCommand';
import { Drivetrain } from './Drivetrain';
import type { Locomotion, LocomotionSnapshot, MotionState, Velocities } from './Locomotion';

/**
 * Car-style driving (M7-2b3, the scout): it turns only while rolling, in
 * arcs no tighter than `turnRadius`, so it has to drive to turn round. Engine,
 * brakes, gearbox and grip work as on tracks.
 *
 * `turn` still means which way the nose should swing, forward or in reverse,
 * so controllers steer wheels and tracks alike; the front wheels' angle that
 * takes is the render layer's business.
 */
export class WheeledLocomotion implements Locomotion {
  private readonly drivetrain: Drivetrain;

  constructor(private readonly def: WheeledLocomotionDef) {
    this.drivetrain = new Drivetrain(def);
  }

  step(command: VehicleCommand, motion: MotionState, dt: number): Velocities {
    const forward = Vec2.fromHeading(motion.heading);
    const right = forward.rotate(Math.PI / 2);
    const current = motion.linearVelocity.dot(forward);
    const speed = this.drivetrain.step(command.throttle, current, dt);
    const side = approach(motion.linearVelocity.dot(right), 0, this.def.grip * dt);

    // From the speed it really has: pushing against a wall, it can't swing round either.
    const tightest = Math.abs(current) / this.def.turnRadius;
    const turnRate = Math.min(this.def.turnRate, tightest);
    const ramp = (this.def.turnRate / this.def.turnAccelTime) * dt;
    const angular = approach(motion.angularVelocity, clamp(command.turn, -1, 1) * turnRate, ramp);
    return { linear: forward.scale(speed).add(right.scale(side)), angular };
  }

  snapshot(): LocomotionSnapshot {
    return this.drivetrain.snapshot();
  }
}
