import type { Transform } from '../core/Transform';
import type { World } from '../core/World';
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

/** Radius of a circle around the whole hull (a box's half-diagonal). */
function boundingRadius(hull: HullDef): number {
  return hull.shape === 'circle' ? hull.width / 2 : Math.hypot(hull.length, hull.width) / 2;
}
