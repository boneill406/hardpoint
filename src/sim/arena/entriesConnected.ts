import { NavGrid, type Cell, type NavGridOptions } from '../ai/NavGrid';
import { Vec2 } from '../core/Vec2';
import type { BoxDef } from './ArenaDef';

/** How far inside an entry (u) a tank stands once it is through. */
const INSIDE = 3;

/**
 * Whether a tank can drive from any of a room's entries (doorways and gates,
 * on its walls) to any other, past `cover`: a flood fill of the nav grid the
 * enemies themselves drive by. Nor may cover seal off a pocket of open ground:
 * a tank that got pushed into one would have no route out (P65).
 */
export function entriesConnected(
  room: BoxDef,
  entries: readonly Vec2[],
  cover: readonly BoxDef[],
  nav: NavGridOptions,
): boolean {
  const { center, width, depth } = room;
  const bounds = {
    minX: center.x - width / 2,
    maxX: center.x + width / 2,
    minZ: center.z - depth / 2,
    maxZ: center.z + depth / 2,
  };
  const grid = new NavGrid(bounds, cover, nav);
  const cells = entries.map((entry) => grid.cellAt(stepInside(entry, room)));
  const [first] = cells;
  if (first === undefined) {
    return entries.length === 0;
  }
  const reached = flood(grid, first);
  return (
    cells.every((cell) => cell !== undefined && reached.has(grid.index(cell.col, cell.row))) &&
    reached.size === openCells(grid)
  );
}

function openCells(grid: NavGrid): number {
  let count = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      if (grid.isOpen(col, row)) {
        count++;
      }
    }
  }
  return count;
}

function stepInside(entry: Vec2, { center, width, depth }: BoxDef): Vec2 {
  const x = Math.min(width / 2 - INSIDE, Math.max(-width / 2 + INSIDE, entry.x - center.x));
  const z = Math.min(depth / 2 - INSIDE, Math.max(-depth / 2 + INSIDE, entry.z - center.z));
  return center.add(new Vec2(x, z));
}

function flood(grid: NavGrid, from: Cell): Set<number> {
  const reached = new Set<number>();
  const queue = [from];
  for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
    const { col, row } = cell;
    if (!grid.isOpen(col, row) || reached.has(grid.index(col, row))) {
      continue;
    }
    reached.add(grid.index(col, row));
    queue.push(
      { col: col + 1, row },
      { col: col - 1, row },
      { col, row: row + 1 },
      { col, row: row - 1 },
    );
  }
  return reached;
}
