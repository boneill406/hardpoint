import { angleDelta } from '../core/angles';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/** The gun points at least this near a man (u to his side), or within this angle (rad) of him from close up. */
const NEAR = 0.9;
const LEAST_ANGLE = 0.05;

/** Whether `enemy`'s gun is trained on `place`, as anyone looking down its barrel can tell. */
export function underAim(enemy: VehicleView, place: Vec2): boolean {
  const way = place.sub(enemy.turretPivot());
  const off = Math.abs(angleDelta(enemy.turret.heading, way.heading()));
  return off < Math.max(LEAST_ANGLE, Math.atan2(NEAR, way.length()));
}
