import { closestPointOnHull } from '../combat/splash';
import type { Vec2 } from '../core/Vec2';
import type { Vehicle } from './Vehicle';

/**
 * A walking soldier's `velocity` with whatever would take him into a vehicle's
 * hull taken out, so he stops at its side or slides along it. His body passes
 * through vehicles in the physics, since a tank must be able to run him over
 * without being stopped (`runOver.ts`).
 */
export function stopAtHulls(
  soldier: Vehicle,
  velocity: Vec2,
  vehicles: readonly Vehicle[],
  dt: number,
): Vec2 {
  const at = soldier.transform.position;
  const reach = soldier.def.hull.width / 2;
  let allowed = velocity;
  for (const vehicle of vehicles) {
    if (vehicle.infantry !== undefined) {
      continue;
    }
    const away = at.sub(closestPointOnHull(vehicle.def.hull, vehicle.transform, at));
    const gap = away.length();
    const out = gap > 1e-6 ? away.scale(1 / gap) : at.sub(vehicle.transform.position).normalize();
    const inward = -allowed.dot(out);
    const room = Math.max(0, gap - reach) / dt;
    if (inward > room) {
      allowed = allowed.add(out.scale(inward - room));
    }
  }
  return allowed;
}
