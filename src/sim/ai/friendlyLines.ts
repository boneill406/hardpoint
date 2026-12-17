import { hullInCone } from '../combat/cone';
import type { SimQueries } from '../core/SimQueries';
import { segmentDistance } from '../core/segments';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/** Room for a man, and a little for the spread of a burst (u). */
const LANE = 0.6;

/** Whether shooting at `target` from `spot` would leave every friend out of the line, and `spot` out of theirs. */
export function laneClear(spot: Vec2, target: Vec2, friends: readonly Vec2[]): boolean {
  return friends.every(
    (friend) =>
      segmentDistance(spot, target, friend, friend) > LANE &&
      segmentDistance(friend, target, spot, spot) > LANE,
  );
}

/** Whether one of his own side stands in his flame (it burns everyone in it). */
export function friendInFlame(world: SimQueries, self: VehicleView): boolean {
  const cone = Object.values(self.def.loadout)[0]?.cone;
  if (cone === undefined) {
    return false;
  }
  const flame = { nozzle: self.turretPivot(), heading: self.turret.heading, ...cone };
  return world
    .vehicles()
    .filter(({ id, faction }) => id !== self.id && faction === self.faction)
    .some(({ def, transform }) => hullInCone(def.hull, transform, flame) !== undefined);
}
