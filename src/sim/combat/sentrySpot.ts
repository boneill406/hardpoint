import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { HullDef } from '../vehicles/VehicleDef';
import type { SentryDeployDef } from './WeaponDef';

/**
 * Where a tank's sentry is set down (walker spike): always just behind its
 * hull, `gap` u off it (Brendan: predictable, and never in the way of where
 * you're driving), if a sentry-sized circle swept back from the tank's center
 * touches nothing on the way (walls, cover, tanks, barrels). Undefined when
 * that's blocked: the deployer then doesn't fire (`DeployBlocked`).
 */
export function sentrySpot(
  owner: VehicleView,
  deploy: SentryDeployDef,
  world: SimQueries,
): Vec2 | undefined {
  const radius = deploy.vehicle.hull.width / 2;
  const { position, heading } = owner.transform;
  const back = Vec2.fromHeading(heading + Math.PI);
  const spot = position.add(back.scale(rearReach(owner.def.hull) + deploy.gap + radius));
  return world.firstHitPoint(position, spot, radius, owner.id) === undefined ? spot : undefined;
}

/** How far the hull reaches behind its center. */
function rearReach(hull: HullDef): number {
  return hull.shape === 'circle' ? hull.width / 2 : hull.length / 2;
}
