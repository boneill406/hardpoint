import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { HullDef } from '../vehicles/VehicleDef';
import type { SentryDeployDef } from './WeaponDef';

/** Where a sentry may go, in order: ahead of the hull, behind it, right, left (turns from the hull's heading). */
const SIDES = [0, Math.PI, Math.PI / 2, -Math.PI / 2] as const;

/**
 * Where a tank's sentry is set down (walker spike): just clear of its hull,
 * `gap` u off it, ahead if there's room, else behind, else to the right or
 * left. "Room" means a sentry-sized circle swept out from the tank's center
 * touches nothing on the way (walls, cover, tanks, barrels), so it never
 * appears inside or through anything. Undefined if no side has room.
 */
export function sentrySpot(
  owner: VehicleView,
  deploy: SentryDeployDef,
  world: SimQueries,
): Vec2 | undefined {
  const radius = deploy.vehicle.hull.width / 2;
  const { position, heading } = owner.transform;
  for (const turn of SIDES) {
    const along = Vec2.fromHeading(heading + turn);
    const sideways = turn !== 0 && turn !== Math.PI;
    const spot = position.add(
      along.scale(halfExtent(owner.def.hull, sideways) + deploy.gap + radius),
    );
    if (world.firstHitPoint(position, spot, radius, owner.id) === undefined) {
      return spot;
    }
  }
  return undefined;
}

/** How far the hull reaches from its center, forward (or back) or to the side. */
function halfExtent(hull: HullDef, sideways: boolean): number {
  if (hull.shape === 'circle' || sideways) {
    return hull.width / 2;
  }
  return hull.length / 2;
}
