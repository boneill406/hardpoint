import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { HullDef } from '../vehicles/VehicleDef';

/**
 * The point of a vehicle's hull (its collision shape: box or circle) nearest
 * to `point`, or `point` itself if it is inside. Splash measures from here,
 * so a long tank isn't safer side-on than end-on.
 */
export function closestPointOnHull(hull: HullDef, transform: Transform, point: Vec2): Vec2 {
  const offset = point.sub(transform.position);
  if (hull.shape === 'circle') {
    const radius = hull.width / 2;
    const distance = offset.length();
    return distance <= radius ? point : transform.position.add(offset.scale(radius / distance));
  }
  const forward = Vec2.fromHeading(transform.heading);
  const right = Vec2.fromHeading(transform.heading + Math.PI / 2);
  const along = clampTo(offset.dot(forward), hull.length / 2);
  const across = clampTo(offset.dot(right), hull.width / 2);
  return transform.position.add(forward.scale(along)).add(right.scale(across));
}

/** Full `damage` at the blast, falling off in a straight line to nothing at `radius`. */
export function splashDamage(splash: { radius: number; damage: number }, distance: number): number {
  if (distance >= splash.radius) {
    return 0;
  }
  return splash.damage * (1 - distance / splash.radius);
}

function clampTo(value: number, half: number): number {
  return Math.max(-half, Math.min(half, value));
}
