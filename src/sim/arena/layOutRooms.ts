import type { Rng } from '../core/Rng';
import type { FloorPlanDef } from './FloorDef';

export interface GridRoom {
  readonly col: number;
  readonly row: number;
  /** 0 for the start; then 1 … `tiers`, harder the more doors lie between it and the start. */
  readonly tier: number;
}

/** Two rooms (by index) with a door between them. */
export interface RoomLink {
  readonly a: number;
  readonly b: number;
}

interface Cell {
  readonly col: number;
  readonly row: number;
}

const NEIGHBORS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/**
 * Which rooms a floor has and how they join: grown from the start one random
 * neighbor at a time, so every room can be reached, then a few extra doors
 * close loops. Rooms come out in order of distance from the start (index 0).
 */
export function layOutRooms(
  rng: Rng,
  plan: Pick<FloorPlanDef, 'rooms' | 'grid' | 'loopChance' | 'tiers'>,
): { rooms: GridRoom[]; links: RoomLink[] } {
  const { grid } = plan;
  if (plan.rooms < 1 || plan.rooms > grid.cols * grid.rows) {
    throw new RangeError(`${plan.rooms} rooms don't fit a ${grid.cols} × ${grid.rows} grid`);
  }
  // The start is at the bottom, so a run heads up-screen.
  const cells: Cell[] = [{ col: rng.int(0, grid.cols - 1), row: 0 }];
  const links: RoomLink[] = [];
  while (cells.length < plan.rooms) {
    const { from, to } = rng.pick(frontier(cells, grid));
    links.push({ a: from, b: cells.length });
    cells.push(to);
  }
  for (const [a, b] of neighborPairs(cells)) {
    const joined = links.some((link) => link.a === a && link.b === b);
    if (!joined && rng.chance(plan.loopChance)) {
      links.push({ a, b });
    }
  }
  return inOrderOfDistance(cells, links, plan.tiers);
}

/** Every free grid place next to a room, with the room it would join. */
function frontier(
  cells: readonly Cell[],
  grid: FloorPlanDef['grid'],
): { readonly from: number; readonly to: Cell }[] {
  return cells.flatMap((cell, from) =>
    NEIGHBORS.map(([dc, dr]) => ({ from, to: { col: cell.col + dc, row: cell.row + dr } })).filter(
      ({ to }) =>
        to.col >= 0 &&
        to.row >= 0 &&
        to.col < grid.cols &&
        to.row < grid.rows &&
        !cells.some((other) => other.col === to.col && other.row === to.row),
    ),
  );
}

function neighborPairs(cells: readonly Cell[]): [number, number][] {
  const pairs: [number, number][] = [];
  cells.forEach((one, a) => {
    cells.forEach((other, b) => {
      if (a < b && Math.abs(one.col - other.col) + Math.abs(one.row - other.row) === 1) {
        pairs.push([a, b]);
      }
    });
  });
  return pairs;
}

/** Renumbers rooms by doors from the start, grades them, and drops empty grid columns and rows. */
function inOrderOfDistance(
  cells: readonly Cell[],
  links: readonly RoomLink[],
  tiers: number,
): { rooms: GridRoom[]; links: RoomLink[] } {
  const distance = distancesFromStart(cells.length, links);
  const order = cells.map((_, i) => i).sort((a, b) => at(distance, a) - at(distance, b) || a - b);
  const newIndex = new Map(order.map((old, index) => [old, index]));
  const left = Math.min(...cells.map((cell) => cell.col));
  const fights = cells.length - 1;
  const rooms = order.map((old, index): GridRoom => {
    const cell = cells[old] ?? { col: 0, row: 0 };
    const tier = index === 0 ? 0 : fights === 1 ? tiers : gradeOf(index, fights, tiers);
    return { col: cell.col - left, row: cell.row, tier };
  });
  const renumber = (old: number): number => newIndex.get(old) ?? 0;
  return {
    rooms,
    links: links.map(({ a, b }) => ({
      a: Math.min(renumber(a), renumber(b)),
      b: Math.max(renumber(a), renumber(b)),
    })),
  };
}

/** Spreads the grades evenly: the first fight is always 1 and the last always the hardest. */
function gradeOf(index: number, fights: number, tiers: number): number {
  return 1 + Math.round(((index - 1) / (fights - 1)) * (tiers - 1));
}

function distancesFromStart(count: number, links: readonly RoomLink[]): number[] {
  const distance = Array.from({ length: count }, () => Number.POSITIVE_INFINITY);
  distance[0] = 0;
  const queue = [0];
  for (let room = queue.shift(); room !== undefined; room = queue.shift()) {
    for (const { a, b } of links) {
      const next = a === room ? b : b === room ? a : undefined;
      if (next !== undefined && at(distance, next) === Number.POSITIVE_INFINITY) {
        distance[next] = at(distance, room) + 1;
        queue.push(next);
      }
    }
  }
  return distance;
}

function at(values: readonly number[], index: number): number {
  return values[index] ?? Number.POSITIVE_INFINITY;
}
