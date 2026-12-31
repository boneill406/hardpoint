import { describe, expect, it } from 'vitest';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { HEAVY } from '../../../src/sim/defs/enemies';
import { ROOM_FLOOR } from '../../../src/sim/defs/rooms';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { SLICE_WAVES } from '../../../src/sim/defs/waves';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../../../src/sim/defs/waveMaps';
import { COOP_ARENA } from '../../../src/sim/defs/arenas';

/** How far apart (u) two boxes are: 0 when they touch or overlap. */
function gapBetween(a: BoxDef, b: BoxDef): number {
  const dx = Math.abs(a.center.x - b.center.x) - (a.width + b.width) / 2;
  const dz = Math.abs(a.center.z - b.center.z) - (a.depth + b.depth) / 2;
  return Math.hypot(Math.max(0, dx), Math.max(0, dz));
}
const point = (at: Vec2): BoxDef => ({ center: at, width: 0, depth: 0 });
/** As the sketcher checks a room: tanks get through 3.5 u, and gates keep 4.5 u clear. */
const RULES = { gap: ROOM_FLOOR.cover.gap, gateClear: ROOM_FLOOR.cover.entryClear } as const;

const MAPS = [
  ...WAVE_MAP_NAMES.map((name) => ({
    name,
    map: WAVE_MAPS[name],
    ...(name === 'alcoves'
      ? { size: { width: 69, depth: 42 }, gates: 11, gateClear: 3 }
      : { size: ROOM_FLOOR.room, gates: 8, gateClear: RULES.gateClear }),
  })),
  {
    name: 'co-op',
    map: COOP_ARENA,
    size: { width: 60, depth: 52 },
    gates: 7,
    gateClear: RULES.gateClear,
  },
];

describe.each(MAPS)('wave map $name', ({ name, map, size, gates, gateClear }) => {
  const walls = map.innerWalls ?? [];
  const pieces = [...map.pillars, ...map.crates];

  it('is its size, every piece on its floor', () => {
    expect([map.width, map.depth]).toEqual([size.width, size.depth]);
    for (const piece of pieces) {
      expect(Math.abs(piece.center.x) + piece.width / 2).toBeLessThanOrEqual(map.width / 2);
      expect(Math.abs(piece.center.z) + piece.depth / 2).toBeLessThanOrEqual(map.depth / 2);
    }
  });

  // Alcoves has gaps only soldiers fit through, on purpose; its routes are checked below.
  it.skipIf(name === 'alcoves')('leaves a tank room between pieces, or has them touch', () => {
    pieces.forEach((piece, i) => {
      for (const other of pieces.slice(i + 1)) {
        const gap = gapBetween(piece, other);
        expect(gap === 0 || gap >= RULES.gap - 1e-9, `${String(i)}`).toBe(true);
      }
    });
  });

  it('has its gates on the walls, each kept clear, and you start in the open', () => {
    expect(map.gates).toHaveLength(gates);
    for (const gate of map.gates) {
      const onWall =
        Math.abs(Math.abs(gate.position.x) - map.width / 2) < 1e-9 ||
        Math.abs(Math.abs(gate.position.z) - map.depth / 2) < 1e-9 ||
        walls.some((wall) => gapBetween(point(gate.position), wall) < 1e-9);
      expect(onWall, gate.name).toBe(true);
      for (const piece of pieces) {
        expect(gapBetween(point(gate.position), piece), gate.name).toBeGreaterThanOrEqual(
          gateClear - 1e-9,
        );
      }
    }
    // Your tank's hull, half its length round where you start, clear of every piece.
    const hull = PLAYER_TANK.hull.length / 2;
    for (const piece of [...pieces, ...walls]) {
      expect(gapBetween(point(map.playerStart.position), piece)).toBeGreaterThan(hull);
    }
  });

  it('lets a tank drive from every spot a gate puts one, to where you start, and walls off no ground', () => {
    const grid = new NavGrid(
      { minX: -map.width / 2, maxX: map.width / 2, minZ: -map.depth / 2, maxZ: map.depth / 2 },
      [...pieces, ...walls],
      NAV_GRID,
    );
    const regionAt = (at: Vec2): number => {
      const cell = grid.cellAt(at);
      return cell === undefined ? 0 : grid.regionOf(cell);
    };
    const yours = regionAt(map.playerStart.position);
    expect(yours).not.toBe(0);
    const { inset, spacing } = SLICE_WAVES.slots;
    for (const { position, heading } of map.gates) {
      const inward = Vec2.fromHeading(heading);
      const across = new Vec2(inward.z, -inward.x);
      const center = position.add(inward.scale(inset));
      // One tank centered, two side by side (GateSpawner.spotsAt).
      for (const offset of [0, -0.5, 0.5]) {
        const spot = center.add(across.scale(offset * spacing));
        expect(regionAt(spot), `${spot.x.toFixed(2)}, ${spot.z.toFixed(2)}`).toBe(yours);
        // The widest hull there is clear of the walls: near a corner, one of two came out inside one.
        const half = HEAVY.vehicle.hull.width / 2;
        expect(map.width / 2 - Math.abs(spot.x)).toBeGreaterThan(half);
        expect(map.depth / 2 - Math.abs(spot.z)).toBeGreaterThan(half);
        for (const wall of walls) {
          expect(gapBetween(point(spot), wall)).toBeGreaterThan(half);
        }
      }
    }
    let open = 0;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        open += grid.isOpen(col, row) ? 1 : 0;
      }
    }
    expect(grid.regionSize(yours)).toBe(open);
  });
});
