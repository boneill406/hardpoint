import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { coverNear } from './CoverSpots';
import { laneClear } from './friendlyLines';
import type { NavGrid } from './NavGrid';

/** A place to fight round: out of sight, with a step to the side that sees the target. */
export interface Corner {
  readonly hide: Vec2;
  /** The first place along that step with a clear line: no more of him shows than has to. */
  readonly peek: Vec2;
}

/** How wide a fighter is and how far it leans out. Distances in u. */
export interface CornerDef {
  /** Half the width that must be out of sight in hiding. */
  readonly halfWidth: number;
  /** The shortest step worth calling hidden, and the longest step out. */
  readonly minStep: number;
  readonly maxStep: number;
}

export interface CornerSearch {
  readonly center: Vec2;
  /** Hiding places lie within this of `center`. */
  readonly reach: number;
  /** Distance to the target. */
  readonly minRange: number;
  readonly maxRange: number;
  /** Others' places: kept `spacing` away from, and out of the line of fire. */
  readonly taken: readonly Vec2[];
  readonly spacing: number;
  /** Places that won't do: fire. */
  readonly unsafe?: (place: Vec2) => boolean;
}

/** Hard against cover: a blocked cell this near (u) counts. */
const HUG_RADIUS = 0.5;
/** Steps tried on the way out (u). */
const STEP = 0.25;
/** A step further than the first clear line, so a hair's movement doesn't lose it (u). */
const MARGIN = 0.1;
const PATH_CHECKS = 4;

/**
 * The nearest corner to fight from (tactics plan): hard against cover, hidden
 * from `target`, and a short step from seeing it. Merely being out of sight
 * isn't enough: from the middle of a wall there is nothing to shoot round.
 */
export function chooseCorner(
  world: SimQueries,
  grid: NavGrid,
  self: VehicleView,
  target: VehicleView,
  def: CornerDef,
  search: CornerSearch,
): Corner | undefined {
  const here = self.transform.position;
  const found = findCorners(grid, target.transform.position, def, search).map((corner) => ({
    corner,
    cost: corner.hide.distanceTo(here) + corner.hide.distanceTo(corner.peek),
  }));
  // Stable sort: ties keep grid order.
  found.sort((a, b) => a.cost - b.cost);
  return found
    .slice(0, PATH_CHECKS)
    .find(({ corner }) => world.findPath(here, corner.hide, self.id) !== undefined)?.corner;
}

/** Every corner within the search, in grid order. */
export function findCorners(
  grid: NavGrid,
  at: Vec2,
  def: CornerDef,
  search: CornerSearch,
): Corner[] {
  const found: Corner[] = [];
  for (const hide of openCells(grid, search.center, search.reach)) {
    const distance = hide.distanceTo(at);
    const usable =
      distance >= search.minRange &&
      distance <= search.maxRange &&
      coverNear(grid, hide, HUG_RADIUS) &&
      search.taken.every((other) => other.distanceTo(hide) >= search.spacing);
    const peek = usable ? peekFrom(grid, hide, at, def) : undefined;
    if (peek !== undefined && laneClear(peek, at, search.taken)) {
      if (search.unsafe?.(hide) === true || search.unsafe?.(peek) === true) {
        continue;
      }
      found.push({ hide, peek });
    }
  }
  return found;
}

/** Where to lean out from `hide` to see `at`: the shortest step to either side. Undefined if `hide` isn't hidden, or no step will do. */
export function peekFrom(grid: NavGrid, hide: Vec2, at: Vec2, def: CornerDef): Vec2 | undefined {
  const across = Vec2.fromHeading(at.sub(hide).heading() + Math.PI / 2);
  const shows = (offset: number): boolean => grid.clearLine(hide.add(across.scale(offset)), at);
  if ([0, -def.halfWidth, def.halfWidth].some(shows)) {
    return undefined;
  }
  for (let step = STEP; step <= def.maxStep + 1e-9; step += STEP) {
    for (const side of [1, -1]) {
      if (shows(side * step)) {
        const peek = hide.add(across.scale(side * Math.max(def.minStep, step + MARGIN)));
        if (grid.segmentOpen(hide, peek) && grid.clearLine(peek, at)) {
          return peek;
        }
      }
    }
  }
  return undefined;
}

function openCells(grid: NavGrid, center: Vec2, reach: number): Vec2[] {
  const { cellSize } = grid.options;
  const cells: Vec2[] = [];
  const steps = Math.ceil(reach / cellSize);
  const middle = grid.cellAt(center);
  if (middle === undefined) {
    return cells;
  }
  for (let row = middle.row - steps; row <= middle.row + steps; row++) {
    for (let col = middle.col - steps; col <= middle.col + steps; col++) {
      const cell = grid.centerOf({ col, row });
      if (grid.isOpen(col, row) && cell.distanceTo(center) <= reach) {
        cells.push(cell);
      }
    }
  }
  return cells;
}
