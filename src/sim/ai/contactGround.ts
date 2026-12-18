import { clamp } from '../core/scalar';
import type { SimQueries } from '../core/SimQueries';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { coverNear } from './CoverSpots';
import { inFire } from './fireSense';
import { allyCost } from './FiringSpots';
import { pointsAround } from './soldierSpots';
import type { SquadAiDef } from './SquadAiDef';

const PATH_CHECKS = 6;
/** Each u nearer or further from the target than it wants to be costs this much walking. */
const OFF_DISTANCE = 2;

/**
 * Ground for a team in contact (P2a): near where it is, never across the
 * field past the target. Within `contact.reach` of the team's `middle`, in
 * sight of the target, and as far from it as the team is now, `closer` u
 * nearer (pressing in), within its rings and its reach (the furthest ring
 * plus the leash, as for any ground). Cover counts for a lot; the flank not
 * at all. Cheapest wins.
 */
export function chooseContactGround(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  def: SquadAiDef,
  middle: Vec2,
  closer: number,
  apartFrom: readonly Vec2[],
): Vec2 | undefined {
  const grid = world.footGrid;
  const { contact } = def;
  if (grid === undefined || contact === undefined) {
    return undefined;
  }
  const at = target.transform.position;
  const { rings } = def.spots;
  const reach = Math.max(...rings) + def.leash;
  const wanted = clamp(middle.distanceTo(at) - closer, Math.min(...rings), reach);
  const sight = { viewer: self.id, target: target.id, throughSmoke: true };
  const scored: { spot: Vec2; cost: number }[] = [];
  for (const spot of pointsAround(middle, contact.reach)) {
    const distance = spot.distanceTo(at);
    const usable =
      distance >= def.minRange &&
      distance <= reach &&
      grid.isOpenAt(spot) &&
      !inFire(world, spot) &&
      world.lineOfSight(spot, at, sight);
    if (usable) {
      const off = OFF_DISTANCE * Math.abs(distance - wanted);
      const cover = coverNear(grid, spot, def.spots.coverRadius) ? def.spots.coverBonus : 0;
      const crowd = allyCost(spot, apartFrom, def.spots);
      scored.push({ spot, cost: spot.distanceTo(middle) + off - cover + crowd });
    }
  }
  // Stable sort: ties keep sampling order, the middle first.
  scored.sort((a, b) => a.cost - b.cost);
  const here = self.transform.position;
  return scored
    .slice(0, PATH_CHECKS)
    .find(({ spot }) => world.findPath(here, spot, self.id) !== undefined)?.spot;
}
