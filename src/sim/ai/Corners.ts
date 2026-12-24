import type { BoxDef } from '../arena/ArenaDef';
import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { laneClear } from './friendlyLines';
import type { NavGrid } from './NavGrid';

/** The end of one side of a piece of cover: what he leans round. */
export interface CoverEdge {
  /** The corner itself. */
  readonly end: Vec2;
  /** Straight out from the side he has his shoulder against. */
  readonly out: Vec2;
  /** Along that side, toward and past the corner. */
  readonly along: Vec2;
  /** How long the side is (u). */
  readonly length: number;
}

/** A place to fight round: flat against cover and out of sight, with a short step along it that sees the target. */
export interface Corner {
  readonly edge: CoverEdge;
  readonly hide: Vec2;
  /** The first place along that step with a clear line: no more of him shows than has to. */
  readonly peek: Vec2;
}

/** How wide a fighter is and how far it leans out. Distances in u. */
export interface CornerDef {
  /** His middle is this far from the cover he is against. */
  readonly standOff: number;
  /** Half the width that must be out of sight in hiding. */
  readonly halfWidth: number;
  /** How far back from the corner he will stand to be hidden, and the longest step out. */
  readonly maxBack: number;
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

/** Places tried along a side (u). */
const STEP = 0.1;
/** Closer to the corner than this (u), he would stick out of it whatever the angle. */
const MIN_BACK = 0.2;
/** A step further than the first clear line, so a hair's movement doesn't lose it (u). */
const MARGIN = 0.08;
/** Other cover may come this much (u) closer than `standOff`: he squeezes by. */
const SQUEEZE = 0.04;
const PATH_CHECKS = 4;

/**
 * The nearest corner to fight from (tactics plan): flat against cover, hidden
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
  // Stable sort: ties keep the arena's order.
  found.sort((a, b) => a.cost - b.cost);
  return found
    .slice(0, PATH_CHECKS)
    .find(({ corner }) => world.findPath(here, corner.hide, self.id) !== undefined)?.corner;
}

/** Every corner within the search, in the arena's order. */
export function findCorners(
  grid: NavGrid,
  at: Vec2,
  def: CornerDef,
  search: CornerSearch,
): Corner[] {
  const found: Corner[] = [];
  for (const box of grid.cover) {
    for (const edge of edgesOf(box)) {
      if (edge.end.distanceTo(search.center) > search.reach + def.maxBack) {
        continue;
      }
      const corner = cornerAt(grid, edge, at, def);
      if (corner !== undefined && usable(corner, at, search)) {
        found.push(corner);
      }
    }
  }
  return found;
}

function usable({ hide, peek }: Corner, at: Vec2, search: CornerSearch): boolean {
  const distance = hide.distanceTo(at);
  return (
    hide.distanceTo(search.center) <= search.reach &&
    distance >= search.minRange &&
    distance <= search.maxRange &&
    search.taken.every((other) => other.distanceTo(hide) >= search.spacing) &&
    laneClear(peek, at, search.taken) &&
    search.unsafe?.(hide) !== true &&
    search.unsafe?.(peek) !== true
  );
}

/**
 * Where to stand at `edge` against someone at `at`: as near the corner as
 * hides him, and how far along to see. Asked again as the target moves, he
 * shuffles along the wall with it. Undefined once the edge no longer helps.
 */
export function cornerAt(
  grid: NavGrid,
  edge: CoverEdge,
  at: Vec2,
  def: CornerDef,
): Corner | undefined {
  const { end, out, along, length } = edge;
  // The side must face away from the target, or he'd be standing in front of his cover.
  if (at.sub(end).dot(out) >= 0) {
    return undefined;
  }
  const place = (past: number): Vec2 => end.add(out.scale(def.standOff)).add(along.scale(past));
  const sees = (past: number): boolean => grid.clearLine(place(past), at);
  let back = MIN_BACK;
  const furthest = Math.min(def.maxBack, length);
  while (sees(-back) || sees(def.halfWidth - back)) {
    back += STEP;
    if (back > furthest) {
      return undefined;
    }
  }
  let step = STEP;
  while (!sees(step - back)) {
    step += STEP;
    if (step > def.maxStep) {
      return undefined;
    }
  }
  const past = step + MARGIN - back;
  const room = def.standOff - SQUEEZE;
  for (let x = -back; x < past + STEP; x += STEP) {
    if (!grid.hasRoom(place(Math.min(x, past)), room)) {
      return undefined;
    }
  }
  return sees(past) ? { edge, hide: place(-back), peek: place(past) } : undefined;
}

/** Both ends of all four sides, turned as the box stands. */
function edgesOf({ center, width, depth, heading = 0 }: BoxDef): CoverEdge[] {
  const forward = Vec2.fromHeading(heading);
  const right = Vec2.fromHeading(heading + Math.PI / 2);
  const sides = [
    { out: forward, along: right, half: width / 2, far: depth / 2 },
    { out: forward.scale(-1), along: right, half: width / 2, far: depth / 2 },
    { out: right, along: forward, half: depth / 2, far: width / 2 },
    { out: right.scale(-1), along: forward, half: depth / 2, far: width / 2 },
  ];
  return sides.flatMap(({ out, along, half, far }) =>
    [1, -1].map((way) => ({
      end: center.add(out.scale(far)).add(along.scale(way * half)),
      out,
      along: along.scale(way),
      length: 2 * half,
    })),
  );
}
