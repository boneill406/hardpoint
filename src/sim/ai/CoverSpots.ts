import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { HideDef } from './AiDef';
import type { NavGrid } from './NavGrid';

/** How many hidden spots get a real path check before giving up. */
const PATH_CHECKS = 4;
/** A spot this near (u) somebody else's is his. */
const TAKEN_WITHIN = 0.8;

/**
 * The nearest place to hide from `target` (M7-2b1b): open ground close by,
 * beside cover, that the target can't see across a hull's width. Undefined
 * when there is nothing near enough, and then the tank simply fights on.
 * With `throughSmoke`, smoke doesn't count as hidden: it won't last.
 * Spots right by a `taken` one are left to whoever has it (soldiers).
 */
export function chooseCoverSpot(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  def: HideDef,
  throughSmoke = false,
  taken: readonly Vec2[] = [],
): Vec2 | undefined {
  const grid = world.navGrid;
  if (grid === undefined) {
    return undefined;
  }
  const here = self.transform.position;
  const threat = target.transform.position;
  let checks = 0;
  // Nearest first, so most searches end after a few sight checks.
  for (const spot of nearby(here, def.searchRadius)) {
    const usable =
      grid.isOpenAt(spot) &&
      spot.distanceTo(threat) >= def.minFromTarget &&
      taken.every((other) => other.distanceTo(spot) >= TAKEN_WITHIN) &&
      coverNear(grid, spot, def.coverRadius) &&
      hidden(world, self, target, spot, def.halfWidth, throughSmoke);
    if (!usable) {
      continue;
    }
    const path = world.findPath(here, spot, self.id);
    if (path !== undefined && pathLength(here, path) <= def.maxDrive) {
      return spot;
    }
    checks++;
    if (checks >= PATH_CHECKS) {
      return undefined;
    }
  }
  return undefined;
}

/** Any blocked cell within `radius` of `spot`: something to tuck in beside. */
export function coverNear(grid: NavGrid, spot: Vec2, radius: number): boolean {
  const step = grid.options.cellSize;
  for (let dz = -radius; dz <= radius; dz += step) {
    for (let dx = -radius; dx <= radius; dx += step) {
      if (Math.hypot(dx, dz) <= radius && !grid.isOpenAt(spot.add(new Vec2(dx, dz)))) {
        return true;
      }
    }
  }
  return false;
}

/** Out of the target's sight at its middle and at both sides, so no track sticks out. */
function hidden(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  spot: Vec2,
  halfWidth: number,
  throughSmoke: boolean,
): boolean {
  const threat = target.transform.position;
  const across = Vec2.fromHeading(spot.sub(threat).heading() + Math.PI / 2);
  return [0, -halfWidth, halfWidth].every(
    (offset) =>
      !world.lineOfSight(spot.add(across.scale(offset)), threat, {
        viewer: self.id,
        target: target.id,
        throughSmoke,
      }),
  );
}

/** Points 1 u apart around `center`, nearest first (equal distances keep grid order). */
function nearby(center: Vec2, radius: number): Vec2[] {
  const points: Vec2[] = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.hypot(dx, dz) <= radius) {
        points.push(center.add(new Vec2(dx, dz)));
      }
    }
  }
  return points.sort((a, b) => a.distanceTo(center) - b.distanceTo(center));
}

function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let length = 0;
  let last = from;
  for (const point of path) {
    length += last.distanceTo(point);
    last = point;
  }
  return length;
}
