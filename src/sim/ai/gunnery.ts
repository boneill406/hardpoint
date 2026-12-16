import { Vec2 } from '../core/Vec2';
import type { SimQueries } from '../core/SimQueries';
import type { VehicleView } from '../vehicles/VehicleView';

// What every AI gunner needs to know, whatever it drives (M7-2b3: shared by
// `AiController` and `ScoutController`).

/** The closest living vehicle of another faction. */
export function nearestHostile(world: SimQueries, self: VehicleView): VehicleView | undefined {
  let best: VehicleView | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const vehicle of world.vehicles()) {
    if (vehicle.faction === self.faction || vehicle.health.depleted) {
      continue;
    }
    const distance = vehicle.transform.position.distanceTo(self.transform.position);
    if (distance < bestDistance) {
      best = vehicle;
      bestDistance = distance;
    }
  }
  return best;
}

export function canSee(world: SimQueries, self: VehicleView, target: VehicleView): boolean {
  const sight = { viewer: self.id, target: target.id };
  return world.lineOfSight(self.turretPivot(), target.transform.position, sight);
}

/** Where to aim: the target, led by `aimLead` × its travel during the round's flight. */
export function leadPoint(self: VehicleView, target: VehicleView, aimLead: number): Vec2 {
  const position = target.transform.position;
  if (aimLead === 0) {
    return position;
  }
  const weapon = Object.values(self.def.loadout)[0];
  const speed = weapon?.projectile.speed ?? Number.POSITIVE_INFINITY;
  const flight = position.distanceTo(self.turretPivot()) / speed;
  return position.add(target.linearVelocity.scale(flight * aimLead));
}

/**
 * True if the first vehicle a shot along the turret would hit, before reaching
 * the target's distance, is on our side. Friendly fire stays on: an ally that
 * moves in after the shot is fired still gets hit (GDD §5).
 */
export function allyInLineOfFire(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  radius: number,
): boolean {
  const pivot = self.turretPivot();
  const reach = pivot.distanceTo(target.transform.position);
  const end = pivot.add(Vec2.fromHeading(self.turret.heading).scale(reach));
  const hit = world.firstVehicleHit(pivot, end, radius, self.id);
  return hit !== undefined && hit.id !== target.id && hit.faction === self.faction;
}

/** Stuck, it needs this much room beyond an end of its hull to move off that way (u). */
const END_ROOM = 0.3;

/** Is there room to move off at this end (1 = front, -1 = back), and something in the way at the other? */
export function onlyClear(world: SimQueries, self: VehicleView, end: 1 | -1): boolean {
  const { position, heading } = self.transform;
  const { length, width } = self.def.hull;
  // Narrower than the hull, so brushing along a wall doesn't count as blocked.
  const radius = width * 0.4;
  const blocked = (way: number): boolean => {
    const reach = way * (length / 2 + END_ROOM - radius);
    const edge = position.add(Vec2.fromHeading(heading).scale(reach));
    return world.firstHitPoint(position, edge, radius, self.id) !== undefined;
  };
  return blocked(-end) && !blocked(end);
}
