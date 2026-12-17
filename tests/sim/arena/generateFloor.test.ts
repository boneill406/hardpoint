import { describe, expect, it } from 'vitest';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import { Arena } from '../../../src/sim/arena/Arena';
import type { FloorDef } from '../../../src/sim/arena/FloorDef';
import { generateFloor } from '../../../src/sim/arena/generateFloor';
import { layOutRooms } from '../../../src/sim/arena/layOutRooms';
import { Rng } from '../../../src/sim/core/Rng';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { ROOM_FLOOR } from '../../../src/sim/defs/rooms';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const floorOf = (seed: number): FloorDef => generateFloor(new Rng(seed), ROOM_FLOOR, NAV_GRID);

/** Open cells reachable from the start, with every door open. */
function reachable(floor: FloorDef): (point: Vec2) => boolean {
  const arena = new Arena(floor.arena);
  const { halfWidth: w, halfDepth: d } = arena;
  const grid = new NavGrid(
    { minX: -w, maxX: w, minZ: -d, maxZ: d },
    [...arena.walls, ...floor.arena.pillars, ...floor.arena.crates],
    NAV_GRID,
  );
  const reached = new Set<number>();
  const start = grid.nearestOpen(floor.arena.playerStart.position);
  const queue = start === undefined ? [] : [start];
  for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
    const { col, row } = cell;
    if (!grid.isOpen(col, row) || reached.has(grid.index(col, row))) {
      continue;
    }
    reached.add(grid.index(col, row));
    queue.push({ col: col + 1, row }, { col: col - 1, row });
    queue.push({ col, row: row + 1 }, { col, row: row - 1 });
  }
  return (point) => {
    const cell = grid.cellAt(point);
    return cell !== undefined && reached.has(grid.index(cell.col, cell.row));
  };
}

describe('generateFloor', () => {
  it('the same seed gives the same floor; another seed another one', () => {
    expect(floorOf(5)).toEqual(floorOf(5));
    expect(floorOf(5)).not.toEqual(floorOf(6));
  });

  it.each(SEEDS)('seed %i: every doorway and gate can be driven to from the start', (seed) => {
    const floor = floorOf(seed);
    const canReach = reachable(floor);
    for (const door of floor.doors) {
      expect(canReach(door.box.center)).toBe(true);
    }
    for (const gate of floor.arena.gates) {
      expect(canReach(gate.position.add(Vec2.fromHeading(gate.heading).scale(3)))).toBe(true);
    }
  });

  it('rooms have cover, the start has no gates, and the player starts in the open', () => {
    let covered = 0;
    for (const seed of SEEDS) {
      const floor = floorOf(seed);
      covered += floor.arena.crates.length + floor.arena.pillars.length;
      expect(floor.rooms[0]?.gates).toEqual([]);
      expect(floor.rooms.slice(1).every((room) => room.gates.length === 4)).toBe(true);
    }
    expect(covered / (SEEDS.length * ROOM_FLOOR.rooms)).toBeGreaterThan(5);
  });

  it('keeps cover off the spot the player starts on', () => {
    for (const seed of SEEDS) {
      const { arena } = floorOf(seed);
      for (const box of [...arena.pillars, ...arena.crates]) {
        const { x, z } = box.center.sub(arena.playerStart.position);
        const clear = Math.abs(x) > box.width / 2 + 1.5 || Math.abs(z) > box.depth / 2 + 1.5;
        expect(clear).toBe(true);
      }
    }
  });
});

describe('layOutRooms', () => {
  it('joins every room, and their fights get harder from the start outward', () => {
    for (const seed of SEEDS) {
      const { rooms, links } = layOutRooms(new Rng(seed), ROOM_FLOOR);
      expect(rooms).toHaveLength(ROOM_FLOOR.rooms);
      const joined = new Set([0]);
      for (let i = 0; i < rooms.length; i++) {
        for (const { a, b } of links) {
          if (joined.has(a) || joined.has(b)) {
            joined.add(a).add(b);
          }
        }
      }
      expect(joined.size).toBe(rooms.length);
      const difficulties = rooms.map((room) => room.difficulty);
      expect(difficulties[0]).toBe(0);
      expect(difficulties[1]).toBe(ROOM_FLOOR.difficulty.first);
      expect(difficulties.at(-1)).toBe(ROOM_FLOOR.difficulty.last);
      expect([...difficulties].sort((a, b) => a - b)).toEqual(difficulties);
    }
  });

  it('rejects more rooms than the grid holds', () => {
    const plan = { ...ROOM_FLOOR, rooms: 5, grid: { cols: 2, rows: 2 } };
    expect(() => layOutRooms(new Rng(1), plan)).toThrow(RangeError);
  });
});
