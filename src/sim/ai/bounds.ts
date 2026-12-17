import type { SimQueries } from '../core/SimQueries';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { findCorners, type Corner, type CornerDef, type CornerSearch } from './Corners';

/** A dash must bring him at least this much (u) nearer to where he is going. */
const PROGRESS = 1.5;
/** Below 1 he prefers the next cover to the furthest he could reach. */
const HURRY = 0.8;
const PATH_CHECKS = 4;

/**
 * The next cover on the way to `goal` (infantry plan): he goes from corner to
 * corner, the nearest that gets him closer, instead of running the whole way.
 * `search` is centered on him; its reach is the longest dash. Undefined with
 * nothing on the way.
 */
export function nextBound(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  goal: Vec2,
  def: CornerDef,
  search: CornerSearch,
): Corner | undefined {
  const grid = world.footGrid;
  if (grid === undefined) {
    return undefined;
  }
  const here = self.transform.position;
  const most = here.distanceTo(goal) - PROGRESS;
  const found = findCorners(grid, target.transform.position, def, search)
    .map((corner) => ({ corner, left: corner.hide.distanceTo(goal) }))
    .filter(({ left }) => left <= most)
    .map(({ corner, left }) => ({ corner, cost: corner.hide.distanceTo(here) + HURRY * left }));
  // Stable sort: ties keep the arena's order.
  found.sort((a, b) => a.cost - b.cost);
  return found
    .slice(0, PATH_CHECKS)
    .find(({ corner }) => world.findPath(here, corner.hide, self.id) !== undefined)?.corner;
}
