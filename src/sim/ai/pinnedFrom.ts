import type { SimQueries } from '../core/SimQueries';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/**
 * Where `target` is being pinned from (M7-2b1b): the position of the ally
 * keeping it busy, which this tank should then go round. Undefined when nobody
 * is, or when this tank is the one doing it.
 *
 * Tanks don't talk to each other: the rule is the same for all of them (of
 * those that see the target within `range`, the first to have arrived pins
 * it), so they agree without sharing any state.
 */
export function pinnedFrom(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  range: number,
): Vec2 | undefined {
  let pinner: VehicleView | undefined;
  for (const vehicle of world.vehicles()) {
    const candidate = vehicle.faction === self.faction && !vehicle.health.depleted;
    if (!candidate || (pinner !== undefined && pinner.id < vehicle.id)) {
      continue;
    }
    const sight = { viewer: vehicle.id, target: target.id };
    const { position } = target.transform;
    if (
      vehicle.transform.position.distanceTo(position) <= range &&
      world.lineOfSight(vehicle.turretPivot(), position, sight)
    ) {
      pinner = vehicle;
    }
  }
  return pinner === undefined || pinner.id === self.id ? undefined : pinner.transform.position;
}
