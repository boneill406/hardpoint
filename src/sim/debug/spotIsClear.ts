import { burnOutWreck, standingWrecks } from '../arena/burnOutWreck';
import { closestPointOnHull } from '../combat/splash';
import type { Transform } from '../core/Transform';
import type { World } from '../core/World';
import type { ModeContext } from '../modes/GameMode';
import { Vehicle } from '../vehicles/Vehicle';
import type { HullDef } from '../vehicles/VehicleDef';

/** No vehicle's bounding circle overlaps a `hull` placed at `transform` (debug respawns wait for this). */
export function spotIsClear(world: World, hull: HullDef, transform: Transform): boolean {
  const reach = boundingRadius(hull);
  return world
    .ofType(Vehicle)
    .every(
      (vehicle) =>
        vehicle.transform.position.distanceTo(transform.position) >=
        reach + boundingRadius(vehicle.def.hull),
    );
}

/**
 * True if no wreck (wrecks plan W1) stands where a `hull` placed at
 * `transform` would be. Any that do burn out, so a respawn there can follow
 * once they are gone (next tick): dummies and the sandbox player come back
 * where they fell, or where the player started.
 */
export function clearWrecksAt(context: ModeContext, hull: HullDef, transform: Transform): boolean {
  const reach = boundingRadius(hull);
  const inTheWay = standingWrecks(context.world).filter(({ size, transform: at }) => {
    const box = { length: size.depth, width: size.width };
    return closestPointOnHull(box, at, transform.position).distanceTo(transform.position) < reach;
  });
  inTheWay.forEach((wreck) => burnOutWreck(context.world, context.events, wreck));
  return inTheWay.length === 0;
}

/** Radius of a circle around the whole hull (a box's half-diagonal). */
function boundingRadius(hull: HullDef): number {
  return hull.shape === 'circle' ? hull.width / 2 : Math.hypot(hull.length, hull.width) / 2;
}
