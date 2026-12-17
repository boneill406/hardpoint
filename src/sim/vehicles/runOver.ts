import { closestPointOnHull } from '../combat/splash';
import { Vec2 } from '../core/Vec2';
import type { Vehicle } from './Vehicle';

/** A vehicle slower than this (u/s) isn't driving over anyone: he just stands beside it. */
const MIN_SPEED = 0.5;

/**
 * Vehicles drive through soldiers (infantry plan): one that reaches `soldier`
 * makes him leap out of its way, sideways from where it is heading.
 * Returns the leap, or undefined if nothing is coming.
 */
export function leapFrom(soldier: Vehicle, vehicle: Vehicle): Vec2 | undefined {
  if (vehicle.infantry !== undefined || vehicle.health.depleted) {
    return undefined;
  }
  const speed = vehicle.linearVelocity.length();
  const at = soldier.transform.position;
  const nearest = closestPointOnHull(vehicle.def.hull, vehicle.transform, at);
  if (speed < MIN_SPEED || nearest.distanceTo(at) >= soldier.def.hull.width / 2) {
    return undefined;
  }
  const way = vehicle.linearVelocity.heading();
  const right = Vec2.fromHeading(way + Math.PI / 2);
  // Dead center, he goes right: always the same way, so replays agree.
  const side = at.sub(vehicle.transform.position).dot(right) < 0 ? -1 : 1;
  return right.scale(side);
}
