import { describe, expect, it } from 'vitest';
import type { ArenaDef, BoxDef } from '../../../src/sim/arena/ArenaDef';
import { entriesConnected } from '../../../src/sim/arena/entriesConnected';
import { generateArena } from '../../../src/sim/arena/generateArena';
import { Rng } from '../../../src/sim/core/Rng';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { SLICE_ARENA, WAVE_ARENA } from '../../../src/sim/defs/arenas';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const arenaOf = (seed: number): ArenaDef => generateArena(new Rng(seed), WAVE_ARENA, NAV_GRID);
const coverOf = (arena: ArenaDef): readonly BoxDef[] => [
  ...arena.pillars,
  ...arena.crates,
  ...(arena.concrete ?? []).map((piece) => piece.box),
];
/** Barriers, and walls counted once each (their blocks touch end to end). */
const concreteSpots = (arena: ArenaDef): number => {
  const pieces = arena.concrete ?? [];
  const barriers = pieces.filter((piece) => piece.kind === 'concreteBarrier').length;
  const blocks = pieces.filter((piece) => piece.kind === 'concreteWall').map((piece) => piece.box);
  const ends = blocks.filter(
    (a) =>
      blocks.filter(
        (b) =>
          b !== a &&
          Math.abs(Math.abs(a.center.x - b.center.x) - (a.width + b.width) / 2) < 1e-6 !==
            Math.abs(Math.abs(a.center.z - b.center.z) - (a.depth + b.depth) / 2) < 1e-6 &&
          (Math.abs(a.center.x - b.center.x) < 1e-6 || Math.abs(a.center.z - b.center.z) < 1e-6),
      ).length === 1,
  ).length;
  return barriers + ends / 2;
};

describe('generateArena (P65)', () => {
  it('the same seed gives the same arena, and other seeds others', () => {
    expect(arenaOf(5)).toEqual(arenaOf(5));
    expect(new Set(SEEDS.map((seed) => JSON.stringify(coverOf(arenaOf(seed))))).size).toBe(
      SEEDS.length,
    );
  });

  it('always finds a layout, with the GDD’s 6–8 pillars (concrete counted as pillars) and 12–16 crates', () => {
    for (const seed of SEEDS) {
      const arena = arenaOf(seed);
      expect(arena.name, `seed ${seed}`).toBe('Generated arena');
      const solid = arena.pillars.length + concreteSpots(arena);
      expect(solid, `seed ${seed}`).toBeGreaterThanOrEqual(6);
      expect(solid, `seed ${seed}`).toBeLessThanOrEqual(8);
      expect(arena.crates.length).toBeGreaterThanOrEqual(12);
      expect(arena.crates.length).toBeLessThanOrEqual(16);
    }
  });

  it('keeps the room, gates and start, with each gate reachable and the way out of it clear', () => {
    for (const seed of SEEDS) {
      const arena = arenaOf(seed);
      expect(arena.gates).toBe(SLICE_ARENA.gates);
      expect(arena.playerStart).toBe(SLICE_ARENA.playerStart);
      const entries = [arena.playerStart.position, ...arena.gates.map((gate) => gate.position)];
      const area = { center: Vec2.ZERO, width: arena.width, depth: arena.depth };
      expect(entriesConnected(area, entries, coverOf(arena), NAV_GRID)).toBe(true);
      for (const entry of entries) {
        for (const { center, width, depth } of coverOf(arena)) {
          const dx = Math.max(Math.abs(entry.x - center.x) - width / 2, 0);
          const dz = Math.max(Math.abs(entry.z - center.z) - depth / 2, 0);
          expect(Math.hypot(dx, dz), `seed ${seed}`).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });

  it('matches left and right, so neither side gate is easier to hold off', () => {
    const key = (x: number, { center, width, depth }: BoxDef): string =>
      [x, center.z, width, depth].map((n) => (n + 0).toFixed(6)).join();
    for (const seed of SEEDS) {
      const cover = coverOf(arenaOf(seed));
      const keys = new Set(cover.map((box) => key(box.center.x, box)));
      expect(cover.every((box) => keys.has(key(0 - box.center.x, box)))).toBe(true);
    }
  });

  it('has no bare stretches: somewhere to hide is always near', () => {
    for (const seed of SEEDS) {
      const cover = coverOf(arenaOf(seed));
      for (let x = -22; x <= 22; x += 4) {
        for (let z = -22; z <= 22; z += 4) {
          const nearest = Math.min(
            ...cover.map(({ center, width, depth }) =>
              Math.hypot(
                Math.max(Math.abs(x - center.x) - width / 2, 0),
                Math.max(Math.abs(z - center.z) - depth / 2, 0),
              ),
            ),
          );
          expect(nearest, `seed ${seed} at ${x}, ${z}`).toBeLessThanOrEqual(11.5);
        }
      }
    }
  });

  it('lays concrete in most arenas, barriers and walls of 3–5 blocks both', () => {
    const arenas = SEEDS.map(arenaOf);
    const withConcrete = arenas.filter((arena) => (arena.concrete ?? []).length > 0);
    expect(withConcrete.length).toBeGreaterThan(SEEDS.length * 0.8);
    const kinds = new Set(arenas.flatMap((arena) => (arena.concrete ?? []).map((p) => p.kind)));
    expect(kinds).toEqual(new Set(['concreteBarrier', 'concreteWall']));
    for (const arena of arenas) {
      const blocks = (arena.concrete ?? []).filter((p) => p.kind === 'concreteWall').length;
      const walls =
        concreteSpots(arena) -
        (arena.concrete ?? []).filter((p) => p.kind === 'concreteBarrier').length;
      expect(blocks).toBeGreaterThanOrEqual(walls * 3);
      expect(blocks).toBeLessThanOrEqual(walls * 5);
    }
  });

  it('falls back to the hand-made arena when nothing fits', () => {
    const plan = { ...WAVE_ARENA, pillars: [50, 60] as const };
    expect(generateArena(new Rng(1), plan, NAV_GRID)).toBe(SLICE_ARENA);
  });
});
