import type { Vec2 } from '../core/Vec2';
import { coverNear } from './CoverSpots';
import type { Cell, NavGrid } from './NavGrid';

/** What crossing a cell (u of extra walking) is worth avoiding, when an enemy may be watching. */
export interface StealthDef {
  /** In the enemy's view. */
  readonly seen: number;
  /** Away from any wall or cover. */
  readonly open: number;
}

/** Cover within this (u) counts as keeping close to it. */
const CLOSE = 0.6;

/** For each grid, which of its cells are close to cover, as far as asked: the same whoever watches. */
const closeToCover = new WeakMap<NavGrid, Int8Array>();

function isClose(grid: NavGrid, index: number, center: Vec2): boolean {
  let known = closeToCover.get(grid);
  if (known === undefined) {
    known = new Int8Array(grid.cols * grid.rows).fill(-1);
    closeToCover.set(grid, known);
  }
  if (known[index] === -1) {
    known[index] = coverNear(grid, center, CLOSE) ? 1 : 0;
  }
  return known[index] === 1;
}

/**
 * Which cells an enemy standing at one place can see, worked out as a path
 * search asks: routes then keep behind cover and close to walls. Walls and
 * cover only, by plain geometry: a route shouldn't lean on a tank that will
 * drive off, or on smoke.
 */
export class Exposure {
  private readonly cells: Int8Array;

  constructor(
    readonly grid: NavGrid,
    readonly watcher: Vec2,
  ) {
    this.cells = new Int8Array(grid.cols * grid.rows).fill(-1);
  }

  cost(cell: Cell, def: StealthDef): number {
    const index = this.grid.index(cell.col, cell.row);
    let known = this.cells[index] ?? -1;
    if (known < 0) {
      const center = this.grid.centerOf(cell);
      const seen = this.grid.clearLine(center, this.watcher) ? 1 : 0;
      known = seen + (isClose(this.grid, index, center) ? 0 : 2);
      this.cells[index] = known;
    }
    return ((known & 1) === 1 ? def.seen : 0) + ((known & 2) === 2 ? def.open : 0);
  }
}
