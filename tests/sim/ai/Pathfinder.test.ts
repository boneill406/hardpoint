import { describe, expect, it } from 'vitest';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import { Pathfinder } from '../../../src/sim/ai/Pathfinder';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { NAV_GRID } from '../../../src/sim/defs/ai';

const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const pathfinder = new Pathfinder();

function gridWith(obstacles: BoxDef[]): NavGrid {
  return new NavGrid(BOUNDS, obstacles, NAV_GRID);
}

/** The path as segments starting from `from`, for checking each leg. */
function legs(from: Vec2, path: readonly Vec2[]): [Vec2, Vec2][] {
  return path.map((point, i) => [i === 0 ? from : (path[i - 1] ?? from), point]);
}

function length(from: Vec2, path: readonly Vec2[]): number {
  return legs(from, path).reduce((sum, [a, b]) => sum + a.distanceTo(b), 0);
}

describe('Pathfinder', () => {
  it('in open ground the path is a single straight leg to the goal', () => {
    const from = new Vec2(-6, -6);
    const to = new Vec2(5, 7);
    expect(pathfinder.findPath(gridWith([]), from, to)).toEqual([to]);
  });

  it('finds a way around a crate in the way, every leg on open cells', () => {
    const crate = { center: new Vec2(0, 0), width: 4, depth: 1.5 };
    const grid = gridWith([crate]);
    const from = new Vec2(0, -6);
    const to = new Vec2(0, 6);
    const path = pathfinder.findPath(grid, from, to);
    expect(path).toBeDefined();
    if (path === undefined) return;
    expect(path.at(-1)).toEqual(to);
    expect(path.length).toBeGreaterThan(1);
    for (const [a, b] of legs(from, path)) {
      expect(grid.segmentOpen(a, b)).toBe(true);
    }
    // Around, within ~10% of the shortest way round the crate kept 1.0 u off
    // (≈ 13.6 u), plus up to a cell of grid rounding.
    expect(length(from, path)).toBeLessThan(15.5);
  });

  it('returns no path into a sealed area, rather than hanging', () => {
    // A ring of walls around (4, 4), too big to count as a pocket; the goal
    // inside is open but unreachable.
    const ring: BoxDef[] = [
      { center: new Vec2(4, 9), width: 10, depth: 0.5 },
      { center: new Vec2(4, -1), width: 10, depth: 0.5 },
      { center: new Vec2(-1, 4), width: 0.5, depth: 10 },
      { center: new Vec2(9, 4), width: 0.5, depth: 10 },
    ];
    const grid = gridWith(ring);
    expect(grid.isOpenAt(new Vec2(4, 4))).toBe(true);
    expect(pathfinder.findPath(grid, new Vec2(-6, -6), new Vec2(4, 4))).toBeUndefined();
  });

  it('never squeezes diagonally between two blocked cells', () => {
    // 1 u cells, tiny clearance: a small blocker in every cell of the diagonal
    // col + row = 9, so the two halves (45 cells each, no pocket) touch only at corners.
    const blockers = Array.from({ length: 10 }, (_, i) => ({
      center: new Vec2(i + 0.5, 9 - i + 0.5),
      width: 0.2,
      depth: 0.2,
    }));
    const grid = new NavGrid({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, blockers, {
      cellSize: 1,
      clearance: 0.1,
    });
    expect(grid.isOpen(0, 8) && grid.isOpen(1, 9) && !grid.isOpen(0, 9)).toBe(true);
    expect(grid.regionOf({ col: 0, row: 0 })).not.toBe(grid.regionOf({ col: 9, row: 9 }));
    expect(pathfinder.findPath(grid, new Vec2(0.5, 0.5), new Vec2(9.5, 9.5))).toBeUndefined();
  });

  it('a tank shut in a small pocket (a wreck left beside it, W1) sets off from the nearest open cell that reaches the goal', () => {
    // Crates north, south and west, and a wreck east, their corners 1.2 u apart:
    // a pocket of four open cells, every way out under the grid's clearance.
    const pocket: BoxDef[] = [
      { center: new Vec2(0, 2.35), width: 2, depth: 1 },
      { center: new Vec2(0, -2.35), width: 2, depth: 1 },
      { center: new Vec2(-2.35, 0), width: 1, depth: 2 },
      { center: new Vec2(2.35, 0), width: 1, depth: 2 },
    ];
    const grid = gridWith(pocket);
    const from = Vec2.ZERO;
    const own = grid.cellAt(from);
    if (own === undefined) throw new Error('off the grid');
    const area = grid.regionSize(grid.regionOf(own)) * NAV_GRID.cellSize ** 2;
    expect(area).toBeGreaterThan(0);
    expect(area).toBeLessThan(16);
    const path = pathfinder.findPath(grid, from, new Vec2(8, 8));
    const exit = path?.[0];
    if (exit === undefined) throw new Error('no path');
    expect(exit.distanceTo(from)).toBeLessThanOrEqual(4);
    const goalRegion = grid.regionOf({ col: 36, row: 36 });
    const exitCell = grid.cellAt(exit);
    expect(exitCell === undefined ? 0 : grid.regionOf(exitCell)).toBe(goalRegion);
    expect(path?.at(-1)).toEqual(new Vec2(8, 8));
  });

  it('a goal shut in a small pocket (a target tucked behind a wreck) gets a path to the nearest open cell that reaches it', () => {
    const pocket: BoxDef[] = [
      { center: new Vec2(0, 2.35), width: 2, depth: 1 },
      { center: new Vec2(0, -2.35), width: 2, depth: 1 },
      { center: new Vec2(-2.35, 0), width: 1, depth: 2 },
      { center: new Vec2(2.35, 0), width: 1, depth: 2 },
    ];
    const grid = gridWith(pocket);
    const from = new Vec2(8, 8);
    const to = Vec2.ZERO;
    const path = pathfinder.findPath(grid, from, to);
    const end = path?.at(-1);
    if (end === undefined) throw new Error('no path');
    expect(end.distanceTo(to)).toBeLessThanOrEqual(4);
    const endCell = grid.cellAt(end);
    const fromCell = grid.cellAt(from);
    if (endCell === undefined || fromCell === undefined) throw new Error('off the grid');
    expect(grid.regionOf(endCell)).toBe(grid.regionOf(fromCell));
  });

  it('a large region shut off (a room behind a shut door) still gets no path', () => {
    const wall: BoxDef[] = [{ center: new Vec2(0, 0), width: 0.5, depth: 20 }];
    const grid = gridWith(wall);
    expect(pathfinder.findPath(grid, new Vec2(-2, 0), new Vec2(2, 0))).toBeUndefined();
  });

  it('from a start inside cover, it first drives to the nearest open cell', () => {
    const pillar = { center: new Vec2(0, 0), width: 2, depth: 2 };
    const grid = gridWith([pillar]);
    const from = new Vec2(1.5, 0); // within the clearance of the pillar's face
    const path = pathfinder.findPath(grid, from, new Vec2(6, 0));
    const first = path?.[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    expect(grid.isOpenAt(first)).toBe(true);
    expect(first.distanceTo(from)).toBeLessThan(1.5);
  });

  it('a goal inside cover ends at the nearest open cell instead', () => {
    const pillar = { center: new Vec2(0, 0), width: 2, depth: 2 };
    const grid = gridWith([pillar]);
    const end = pathfinder.findPath(grid, new Vec2(-6, -6), new Vec2(0, 0))?.at(-1);
    expect(end).toBeDefined();
    if (end === undefined) return;
    expect(grid.isOpenAt(end)).toBe(true);
    expect(end.length()).toBeLessThan(3);
  });

  it('extra cell cost steers the path around a costly area (other tanks, plan D6)', () => {
    const grid = gridWith([]);
    const from = new Vec2(0, -6);
    const to = new Vec2(0, 6);
    const costly = (cell: { col: number; row: number }): number => {
      const center = grid.centerOf(cell);
      return center.length() < 2 ? 50 : 0;
    };
    const path = pathfinder.findPath(grid, from, to, costly);
    expect(path).toBeDefined();
    if (path === undefined) return;
    expect(path.length).toBeGreaterThan(1);
    // No waypoint, and no leg midpoint, passes through the costly disc.
    for (const [a, b] of legs(from, path)) {
      expect(a.lerp(b, 0.5).length()).toBeGreaterThan(1.5);
    }
  });

  it('the same grid and endpoints always give the same path', () => {
    const grid = gridWith([
      { center: new Vec2(0, 0), width: 4, depth: 1.5 },
      { center: new Vec2(-4, 4), width: 1.5, depth: 1.5 },
    ]);
    const a = pathfinder.findPath(grid, new Vec2(-1, -7), new Vec2(2, 7));
    const b = new Pathfinder().findPath(grid, new Vec2(-1, -7), new Vec2(2, 7));
    expect(a).toEqual(b);
  });
});
