import type { SimQueries } from '../core/SimQueries';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { findCorners, type Corner, type CornerDef } from './Corners';
import { allyCost, flankCost, type SpotSearch } from './FiringSpots';
import type { SquadAiDef } from './SquadAiDef';

/** Corners counted toward a place's worth: one each, with one to spare. */
const ENOUGH = 4;
/** What each is worth in walking (u). */
const CORNER_WORTH = 4;
/** Once in the fight they work their way forward: far-off ground costs this many times the walk. */
const MOVE_COST = 2.5;
const PATH_CHECKS = 6;

/**
 * Ground for a team to fight from (tactics plan): the middle of a cluster of
 * corners, so everyone has one to shoot round. Otherwise judged as any firing
 * spot: near, away from allies, and round the target from the other team.
 */
export function chooseCornerGround(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  corner: CornerDef,
  team: SquadAiDef,
  search: SpotSearch,
): Vec2 | undefined {
  const grid = world.footGrid;
  if (grid === undefined) {
    return undefined;
  }
  const at = target.transform.position;
  const here = self.transform.position;
  const { rings, minMove } = team.spots;
  const corners = findCorners(grid, at, corner, {
    center: at,
    reach: Math.max(...rings),
    minRange: Math.min(...rings),
    maxRange: Math.max(...rings),
    taken: [],
    spacing: 0,
  });
  const scored = corners
    .filter(({ hide }) => !search.repositioning || hide.distanceTo(here) >= minMove)
    .map((place) => ({
      spot: place.peek,
      cost:
        place.hide.distanceTo(here) * (search.repositioning ? MOVE_COST : 1) +
        allyCost(place.hide, search.apartFrom ?? [], team.spots) +
        flankCost(place.hide, at, team.spots, search.pinnedFrom) -
        CORNER_WORTH * roomFor(place, corners, team),
    }));
  // Stable sort: ties keep grid order.
  scored.sort((a, b) => a.cost - b.cost);
  return scored
    .slice(0, PATH_CHECKS)
    .find(({ spot }) => world.findPath(here, spot, self.id) !== undefined)?.spot;
}

/** How many soldiers, spaced out, would find a corner within the team's leash of this one. */
function roomFor(place: Corner, corners: readonly Corner[], team: SquadAiDef): number {
  const kept: Vec2[] = [place.hide];
  for (const { hide } of corners) {
    if (kept.length >= ENOUGH) {
      break;
    }
    const near = hide.distanceTo(place.peek) <= team.leash;
    if (near && kept.every((other) => other.distanceTo(hide) >= team.spacing)) {
      kept.push(hide);
    }
  }
  return kept.length;
}
