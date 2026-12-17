import { describe, expect, it } from 'vitest';
import { Exposure } from '../../../src/sim/ai/Exposure';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import { Pathfinder } from '../../../src/sim/ai/Pathfinder';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { FOOT_GRID } from '../../../src/sim/defs/ai';

const BOUNDS = { minX: -15, maxX: 15, minZ: -15, maxZ: 15 };
/** A long wall between the watcher and half of the way. */
const WALL = { center: new Vec2(0, 0), width: 16, depth: 1 };
const STEALTH = { seen: 3, open: 0.5 };

describe('Exposure', () => {
  const grid = new NavGrid(BOUNDS, [WALL], FOOT_GRID);
  const exposure = new Exposure(grid, new Vec2(0, -10));
  const costAt = (point: Vec2): number => {
    const cell = grid.cellAt(point);
    return cell === undefined ? Number.NaN : exposure.cost(cell, STEALTH);
  };

  it('is nothing behind a wall, and most out in the open in view', () => {
    expect(costAt(new Vec2(0, 1.5))).toBe(0);
    expect(costAt(new Vec2(0, 8))).toBe(0.5);
    expect(costAt(new Vec2(0, -1.5))).toBe(3);
    expect(costAt(new Vec2(0, -6))).toBe(3.5);
  });

  it('takes a path round behind the wall instead of across its front', () => {
    const from = new Vec2(-10, -1);
    const to = new Vec2(10, -1);
    const finder = new Pathfinder();
    const direct = finder.findPath(grid, from, to) ?? [];
    const hidden = finder.findPath(grid, from, to, (cell) => exposure.cost(cell, STEALTH)) ?? [];
    expect(direct.every(({ z }) => z < 0)).toBe(true);
    expect(hidden.some(({ z }) => z > 0)).toBe(true);
  });
});
