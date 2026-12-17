import { Vec2 } from '../core/Vec2';
import type { VehicleView } from './VehicleView';

/**
 * Whether `vehicle`, going `way`, reaches `soldier` within `distance` u of
 * driving. Returns the direction that takes him out of its path soonest, or
 * undefined if he isn't in it.
 */
export function inLane(
  vehicle: VehicleView,
  soldier: VehicleView,
  way: number,
  distance: number,
): Vec2 | undefined {
  const apart = soldier.transform.position.sub(vehicle.transform.position);
  const right = Vec2.fromHeading(way + Math.PI / 2);
  const along = apart.dot(Vec2.fromHeading(way));
  const across = apart.dot(right);
  const { length, width } = vehicle.def.hull;
  const body = soldier.def.hull.width;
  const reached = along > 0 && along < (length + body) / 2 + distance;
  if (!reached || Math.abs(across) > (width + body) / 2) {
    return undefined;
  }
  // Dead center, he goes right: always the same way, so replays agree.
  return right.scale(across < 0 ? -1 : 1);
}
