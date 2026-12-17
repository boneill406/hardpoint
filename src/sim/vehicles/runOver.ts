import { closestPointOnHull } from '../combat/splash';
import type { Vec2 } from '../core/Vec2';
import type { Vehicle } from './Vehicle';
import { inLane } from './lane';

/** A vehicle slower than this (u/s) runs over nobody: he just stands beside it. */
const CRUSH_SPEED = 0.5;
/** How near its hull he must be to be caught, as a share of his width: a brush past him isn't a hit. */
const CAUGHT = 0.25;

/** What a vehicle driving at a soldier means for him this tick. */
export type Meeting =
  | { readonly kind: 'crushed' }
  /** About to be reached: he can still jump, along `way`. */
  | { readonly kind: 'charged'; readonly way: Vec2 };

/**
 * Vehicles drive through soldiers (infantry plan) and kill those they catch,
 * their own side's included. He sees one coming `warning` seconds before.
 */
export function meet(soldier: Vehicle, vehicle: Vehicle, warning: number): Meeting | undefined {
  const speed = vehicle.linearVelocity.length();
  if (vehicle.infantry !== undefined || vehicle.health.depleted || speed < CRUSH_SPEED) {
    return undefined;
  }
  const at = soldier.transform.position;
  const away = at.sub(closestPointOnHull(vehicle.def.hull, vehicle.transform, at));
  const gap = away.length();
  // Beside it, he is only brushed past; in front of it, or under it, he is caught.
  const drivenInto = gap < 1e-6 || vehicle.linearVelocity.dot(away) / gap >= CRUSH_SPEED;
  if (drivenInto && gap < soldier.def.hull.width * CAUGHT) {
    return { kind: 'crushed' };
  }
  const way = vehicle.linearVelocity.heading();
  const aside = inLane(vehicle, soldier, way, speed * warning);
  return aside === undefined ? undefined : { kind: 'charged', way: aside };
}
