import { Vec2 } from '../../core/Vec2';
import type { Locomotion, LocomotionSnapshot, Velocities } from './Locomotion';

/**
 * A vehicle that never moves (walker spike: a deployed sentry). Every command
 * gives zero velocity; the turret still aims and the guns still fire, since
 * those are the vehicle's, not locomotion's. The physics body is anchored
 * as well (`PhysicsBridge`), so contacts can't push it either.
 */
export class StaticLocomotion implements Locomotion {
  step(): Velocities {
    return { linear: Vec2.ZERO, angular: 0 };
  }

  snapshot(): LocomotionSnapshot {
    return {};
  }
}
