import type { Vec2 } from '../core/Vec2';
import type { Cell, NavGrid } from './NavGrid';

/** Extra cost (≥ 0) for entering a cell, e.g. near another tank (M4 plan D6). */
export type CellCost = (cell: Cell) => number;

const DIAGONAL = Math.SQRT2;

/**
 * A start in a region this small (u²) that can't reach the goal is a pocket:
 * cover that came after it (a wreck, wrecks plan W1) shut it in with less than
 * the grid's clearance to get out, though the tank fits where it came in.
 */
const POCKET_AREA = 16;
/** It sets off from the nearest open cell that reaches the goal, if one is this near (u). */
const POCKET_ESCAPE = 4;
/**
 * A goal shut in such a pocket (a tank parked in a corner wrecks closed) is
 * reached as near as the start's region goes, if that is this near it (u):
 * without it an AI had no path and stood still for good (soak, seed 4).
 */
const POCKET_REACH = 8;
const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Grid A* (M4 plan D3): 8-connected, octile-distance heuristic, never cutting a
 * blocked corner. The cell path is then straightened (waypoints dropped while
 * the straight line stays on open cells), so tanks drive lines, not staircases.
 *
 * Deterministic: ties in the open list break by insertion order, never by
 * object or hash order.
 */
export class Pathfinder {
  /**
   * Waypoints from `from` to `to` (world units), excluding the start, ending at
   * the goal. A start or goal inside blocked cells is moved to the nearest open
   * cell. A start shut in a small pocket (`POCKET_AREA`) sets off from the
   * nearest open cell that reaches the goal, within `POCKET_ESCAPE`; a goal
   * shut in one ends at the nearest cell the start reaches, within
   * `POCKET_REACH`. Undefined if no path exists.
   */
  findPath(grid: NavGrid, from: Vec2, to: Vec2, cost?: CellCost): Vec2[] | undefined {
    const extraCost = cost && remembered(grid, cost);
    const asked = grid.isOpenAt(to) ? grid.cellAt(to) : grid.nearestOpen(to);
    const own = grid.isOpenAt(from) ? grid.cellAt(from) : grid.nearestOpen(from);
    const start =
      asked === undefined || own === undefined ? own : outOfPocket(grid, from, own, asked);
    const goal =
      asked === undefined || start === undefined ? asked : toPocket(grid, to, asked, start);
    const goalOpen = grid.isOpenAt(to) && goal === asked;
    const startOpen = start !== undefined && own === start && grid.isOpenAt(from);
    if (start === undefined || goal === undefined) {
      return undefined;
    }
    // Open cells join only within a region, so a search between two would
    // fail, but only after visiting every cell it can reach: an ally whose
    // place is behind a shut door, a dozen at once, took 200 ms (2026-12-28).
    if (grid.regionOf(start) !== grid.regionOf(goal)) {
      return undefined;
    }
    const cells = search(grid, start, goal, extraCost);
    if (cells === undefined) {
      return undefined;
    }
    const points = cells.map((cell) => grid.centerOf(cell));
    if (goalOpen) {
      points[points.length - 1] = to;
    }
    // From an open start, straighten from the real position; from a blocked one,
    // first drive to the nearest open cell's center.
    const anchor = startOpen ? from : grid.centerOf(start);
    const costs = cells.map((cell) => extraCost?.(cell) ?? 0);
    const smoothed = smooth(grid, anchor, points.slice(1), costs, extraCost);
    return startOpen ? smoothed : [anchor, ...smoothed];
  }
}

/**
 * `own`, or, when it lies in a small region the goal isn't in, the nearest
 * open cell within reach that is in the goal's region (undefined if none).
 */
function outOfPocket(grid: NavGrid, from: Vec2, own: Cell, goal: Cell): Cell | undefined {
  const region = grid.regionOf(own);
  const goalRegion = grid.regionOf(goal);
  const area = grid.regionSize(region) * grid.options.cellSize ** 2;
  if (region === goalRegion || area > POCKET_AREA) {
    return own;
  }
  const exit = grid.nearestOpen(from, (cell) => grid.regionOf(cell) === goalRegion);
  return exit !== undefined && grid.centerOf(exit).distanceTo(from) <= POCKET_ESCAPE ? exit : own;
}

/**
 * `goal`, or, when it lies in a small region `start` isn't in, the nearest
 * open cell to `to` in `start`'s region, if one is within reach: as near as
 * the tank can get.
 */
function toPocket(grid: NavGrid, to: Vec2, goal: Cell, start: Cell): Cell {
  const region = grid.regionOf(goal);
  const startRegion = grid.regionOf(start);
  const area = grid.regionSize(region) * grid.options.cellSize ** 2;
  if (region === startRegion || area > POCKET_AREA) {
    return goal;
  }
  const near = grid.nearestOpen(to, (cell) => grid.regionOf(cell) === startRegion);
  return near !== undefined && grid.centerOf(near).distanceTo(to) <= POCKET_REACH ? near : goal;
}

/**
 * `cost`, worked out once per cell: a search asks for the same cell from every
 * side, and again while straightening. On the soldiers' fine grid that made one
 * route take up to 50 ms.
 */
function remembered(grid: NavGrid, cost: CellCost): CellCost {
  const known = new Float64Array(grid.cols * grid.rows).fill(Number.NaN);
  return (cell) => {
    const index = grid.index(cell.col, cell.row);
    let value = known[index] ?? Number.NaN;
    if (Number.isNaN(value)) {
      value = cost(cell);
      known[index] = value;
    }
    return value;
  };
}

function search(
  grid: NavGrid,
  start: Cell,
  goal: Cell,
  extraCost: CellCost | undefined,
): Cell[] | undefined {
  const size = grid.cols * grid.rows;
  const cost = new Float64Array(size).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open = new OpenList();
  const startIndex = grid.index(start.col, start.row);
  const goalIndex = grid.index(goal.col, goal.row);
  cost[startIndex] = 0;
  open.push(startIndex, octile(start, goal));

  for (let current = open.pop(); current !== undefined; current = open.pop()) {
    if (current === goalIndex) {
      return trace(grid, parent, goalIndex);
    }
    if (closed[current] === 1) {
      continue;
    }
    closed[current] = 1;
    const col = current % grid.cols;
    const row = Math.floor(current / grid.cols);
    for (const [dc, dr] of NEIGHBORS) {
      if (!grid.isOpen(col + dc, row + dr)) {
        continue;
      }
      const nextIndex = grid.index(col + dc, row + dr);
      if (closed[nextIndex] === 1) {
        continue; // reached the cheapest way already
      }
      const diagonal = dc !== 0 && dr !== 0;
      if (diagonal && (!grid.isOpen(col + dc, row) || !grid.isOpen(col, row + dr))) {
        continue; // never cut a blocked corner
      }
      const next = { col: col + dc, row: row + dr };
      const step = (diagonal ? DIAGONAL : 1) + (extraCost?.(next) ?? 0);
      const candidate = (cost[current] ?? 0) + step;
      if (candidate < (cost[nextIndex] ?? Number.POSITIVE_INFINITY)) {
        cost[nextIndex] = candidate;
        parent[nextIndex] = current;
        open.push(nextIndex, candidate + octile(next, goal));
      }
    }
  }
  return undefined;
}

function trace(grid: NavGrid, parent: Int32Array, goalIndex: number): Cell[] {
  const cells: Cell[] = [];
  for (let index = goalIndex; index !== -1; index = parent[index] ?? -1) {
    cells.push({ col: index % grid.cols, row: Math.floor(index / grid.cols) });
  }
  return cells.reverse();
}

/** Cell-step distance allowing diagonals: exact on an empty grid, so A* stays optimal. */
function octile(a: Cell, b: Cell): number {
  const dx = Math.abs(a.col - b.col);
  const dz = Math.abs(a.row - b.row);
  return Math.max(dx, dz) + (DIAGONAL - 1) * Math.min(dx, dz);
}

/**
 * Greedy string-pulling: from each anchor, jump to the furthest point still in
 * open, straight line. A shortcut may not cross cells costlier than the worst
 * one on the stretch of path it replaces, so straightening never undoes what
 * the extra cost steered around.
 *
 * `costs[k]` is the extra cost of the k-th cell of the raw path; `points[k]` is
 * that path's (k + 1)-th cell, since the start cell is dropped.
 */
function smooth(
  grid: NavGrid,
  anchor: Vec2,
  points: readonly Vec2[],
  costs: readonly number[],
  extraCost: CellCost | undefined,
): Vec2[] {
  const result: Vec2[] = [];
  let from = anchor;
  let fromCell = 0;
  let i = 0;
  while (i < points.length) {
    let furthest = i;
    // The costliest cell on the stretch from here to each later point.
    const worst = costs.slice(fromCell);
    for (let k = 1; k < worst.length; k++) {
      worst[k] = Math.max(worst[k] ?? 0, worst[k - 1] ?? 0);
    }
    for (let j = points.length - 1; j > i; j--) {
      const target = points[j];
      const allowed = worst[j + 1 - fromCell] ?? 0;
      const withinCost = (cell: Cell): boolean => (extraCost?.(cell) ?? 0) <= allowed;
      if (target !== undefined && grid.everyCellOnSegment(from, target, withinCost)) {
        furthest = j;
        break;
      }
    }
    const next = points[furthest];
    if (next === undefined) {
      break;
    }
    result.push(next);
    from = next;
    fromCell = furthest + 1;
    i = furthest + 1;
  }
  return result;
}

interface OpenEntry {
  readonly index: number;
  readonly priority: number;
  readonly order: number;
}

/** Binary min-heap of cell indices by priority; equal priorities pop in insertion order. */
class OpenList {
  private readonly items: OpenEntry[] = [];
  private counter = 0;

  push(index: number, priority: number): void {
    this.items.push({ index, priority, order: this.counter++ });
    this.up(this.items.length - 1);
  }

  pop(): number | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (top === undefined || last === undefined) {
      return undefined;
    }
    if (this.items.length > 0) {
      this.items[0] = last;
      this.down(0);
    }
    return top.index;
  }

  private less(a: number, b: number): boolean {
    const x = this.items[a];
    const y = this.items[b];
    if (x === undefined || y === undefined) {
      return false;
    }
    return x.priority < y.priority || (x.priority === y.priority && x.order < y.order);
  }

  private swap(a: number, b: number): void {
    const x = this.items[a];
    const y = this.items[b];
    if (x !== undefined && y !== undefined) {
      this.items[a] = y;
      this.items[b] = x;
    }
  }

  private up(start: number): void {
    let child = start;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (!this.less(child, parent)) {
        return;
      }
      this.swap(child, parent);
      child = parent;
    }
  }

  private down(start: number): void {
    let parent = start;
    for (;;) {
      const left = 2 * parent + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < this.items.length && this.less(left, smallest)) {
        smallest = left;
      }
      if (right < this.items.length && this.less(right, smallest)) {
        smallest = right;
      }
      if (smallest === parent) {
        return;
      }
      this.swap(parent, smallest);
      parent = smallest;
    }
  }
}
