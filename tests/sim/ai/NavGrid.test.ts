import { describe, expect, it } from 'vitest';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import { Vec2 } from '../../../src/sim/core/Vec2';

/** 20 × 20 floor centered on the origin, 0.5 u cells, 1 u clearance (the game's values). */
const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const OPTIONS = { cellSize: 0.5, clearance: 1.0 };
const PILLAR = { center: new Vec2(0, 0), width: 2, depth: 2 };

describe('NavGrid', () => {
  it('covers the floor in cells of the given size', () => {
    const grid = new NavGrid(BOUNDS, [], OPTIONS);
    expect([grid.cols, grid.rows]).toEqual([40, 40]);
    expect(grid.cellAt(new Vec2(-10, -10))).toEqual({ col: 0, row: 0 });
    expect(grid.cellAt(new Vec2(9.99, 9.99))).toEqual({ col: 39, row: 39 });
    expect(grid.cellAt(new Vec2(10.1, 0))).toBeUndefined();
    expect(grid.centerOf({ col: 0, row: 0 })).toEqual(new Vec2(-9.75, -9.75));
  });

  it('every point of an open cell is at least the clearance from every obstacle', () => {
    const crate = { center: new Vec2(3, -4), width: 1.5, depth: 1.5 };
    const grid = new NavGrid(BOUNDS, [PILLAR, crate], OPTIONS);
    const half = OPTIONS.cellSize / 2;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        if (!grid.isOpen(col, row)) continue;
        const center = grid.centerOf({ col, row });
        for (const [dx, dz] of [
          [-half, -half],
          [half, -half],
          [-half, half],
          [half, half],
        ] as const) {
          const corner = center.add(new Vec2(dx, dz));
          for (const box of [PILLAR, crate]) {
            const gx = Math.max(Math.abs(corner.x - box.center.x) - box.width / 2, 0);
            const gz = Math.max(Math.abs(corner.z - box.center.z) - box.depth / 2, 0);
            expect(Math.hypot(gx, gz)).toBeGreaterThanOrEqual(OPTIONS.clearance - 1e-9);
          }
        }
      }
    }
  });

  it('blocks a cell whose far side is clear but whose near side is too close', () => {
    const grid = new NavGrid(BOUNDS, [PILLAR], OPTIONS);
    // Pillar face at x = 1. The cell x 2.0–2.5 has its near edge 1.0 away, but corners are
    // tested from the center with half the diagonal added, so it is blocked; x 2.5–3.0 is open.
    expect(grid.isOpenAt(new Vec2(0, 0))).toBe(false);
    expect(grid.isOpenAt(new Vec2(2.25, 0))).toBe(false);
    expect(grid.isOpenAt(new Vec2(2.75, 0))).toBe(true);
  });

  it('a box turned at an angle blocks its own footprint, not the one it would have square', () => {
    // A wreck turned a quarter: 4 u long across x, 1 u wide along z.
    const wreck = { center: new Vec2(0, 0), width: 1, depth: 4, heading: Math.PI / 2 };
    const grid = new NavGrid(BOUNDS, [wreck], OPTIONS);
    expect(grid.isOpenAt(new Vec2(2.75, 0))).toBe(false);
    expect(grid.isOpenAt(new Vec2(0, 2.25))).toBe(true);
    expect(grid.hasRoom(new Vec2(1.5, 0), 0.2)).toBe(false);
    expect(grid.hasRoom(new Vec2(0, 1.5), 0.2)).toBe(true);
    expect(grid.clearLine(new Vec2(1.5, -3), new Vec2(1.5, 3))).toBe(false);
    expect(grid.clearLine(new Vec2(-3, 1.5), new Vec2(3, 1.5))).toBe(true);
  });

  it('cells off the grid count as blocked', () => {
    const grid = new NavGrid(BOUNDS, [], OPTIONS);
    expect(grid.isOpen(-1, 0)).toBe(false);
    expect(grid.isOpen(0, 40)).toBe(false);
    expect(grid.isOpenAt(new Vec2(0, 11))).toBe(false);
  });

  it('a segment is open only if it never crosses a blocked cell', () => {
    const grid = new NavGrid(BOUNDS, [PILLAR], OPTIONS);
    expect(grid.segmentOpen(new Vec2(-5, 3), new Vec2(5, 3))).toBe(true);
    expect(grid.segmentOpen(new Vec2(-5, 0), new Vec2(5, 0))).toBe(false);
  });

  it('finds the nearest open cell to a point inside cover', () => {
    const grid = new NavGrid(BOUNDS, [PILLAR], OPTIONS);
    const near = grid.nearestOpen(new Vec2(0.4, 0.1));
    expect(near).toBeDefined();
    if (near === undefined) return;
    expect(grid.isOpen(near.col, near.row)).toBe(true);
    // The nearest open cells start 2.5 u out along an axis.
    expect(grid.centerOf(near).length()).toBeLessThan(3);
  });

  it('open cells joined edge to edge share a region; a wall across the floor makes two', () => {
    const grid = new NavGrid(
      { minX: 0, maxX: 10, minZ: 0, maxZ: 4 },
      [{ center: new Vec2(5, 2), width: 0.5, depth: 4 }],
      { cellSize: 1, clearance: 0.3 },
    );
    const left = grid.regionOf({ col: 0, row: 0 });
    const right = grid.regionOf({ col: 9, row: 3 });
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(0);
    expect(left).not.toBe(right);
    expect(grid.regionOf({ col: 3, row: 3 })).toBe(left);
    expect(grid.regionOf({ col: 5, row: 0 })).toBe(0);
    expect(grid.regionSize(left)).toBe(16);
    expect(grid.nearestOpen(new Vec2(4.5, 2.25), (cell) => grid.regionOf(cell) === right)).toEqual({
      col: 6,
      row: 2,
    });
  });

  it('nearestOpen returns undefined when nothing is open', () => {
    const wall = { center: Vec2.ZERO, width: 30, depth: 30 };
    expect(new NavGrid(BOUNDS, [wall], OPTIONS).nearestOpen(Vec2.ZERO)).toBeUndefined();
  });
});
