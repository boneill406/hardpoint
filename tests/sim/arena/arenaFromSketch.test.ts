import { describe, expect, it } from 'vitest';
import {
  arenaFromSketch,
  readSketch,
  type RoomSketch,
} from '../../../src/sim/arena/arenaFromSketch';
import { WAVE_MAPS } from '../../../src/sim/defs/waveMaps';

/** The sketcher's Courtyard as it starts, copied from its Copy button (2026-12-27). */
const COURTYARD_TEXT = [
  'Hardpoint room v2: Courtyard, 40 x 34 u outside (origin in the middle, +z up; floor and cut rectangles as left, right, bottom, top)',
  '{"name":"Courtyard","floor":[{"l":-20,"r":20,"b":-17,"t":17}],"cut":[],"gates":[{"x":-13.2,"z":17,"faces":"-z"},{"x":-13.2,"z":-17,"faces":"+z"},{"x":20,"z":-11.22,"faces":"-x"},{"x":-20,"z":-11.22,"faces":"+x"},{"x":13.2,"z":17,"faces":"-z"},{"x":13.2,"z":-17,"faces":"+z"},{"x":20,"z":11.22,"faces":"-x"},{"x":-20,"z":11.22,"faces":"+x"}],"doors":[{"x":0,"z":17,"faces":"-z"},{"x":0,"z":-17,"faces":"+z"},{"x":20,"z":0,"faces":"-x"},{"x":-20,"z":0,"faces":"+x"}],"start":{"x":0,"z":-13},"pillars":[{"x":6.5,"z":7,"width":5,"depth":1.5},{"x":-6.5,"z":7,"width":5,"depth":1.5},{"x":6.5,"z":-7,"width":5,"depth":1.5},{"x":-6.5,"z":-7,"width":5,"depth":1.5},{"x":8.25,"z":4.25,"width":1.5,"depth":4},{"x":-8.25,"z":4.25,"width":1.5,"depth":4},{"x":8.25,"z":-4.25,"width":1.5,"depth":4},{"x":-8.25,"z":-4.25,"width":1.5,"depth":4}],"crates":[{"x":0,"z":0},{"x":14.5,"z":5},{"x":-14.5,"z":5},{"x":14.5,"z":-5},{"x":-14.5,"z":-5}]}',
  'warnings: none',
  'notes: none',
].join('\n');

const square = (half: number): RoomSketch => ({
  name: 'Square',
  floor: [{ l: -half, r: half, b: -half, t: half }],
  cut: [],
  gates: [{ x: half, z: 0, faces: '-x' }],
  doors: [],
  start: { x: 0, z: 0 },
  pillars: [],
  crates: [],
});

const key = (x: number, z: number): string => `${x.toFixed(2)},${z.toFixed(2)}`;

describe('arenaFromSketch', () => {
  it("reads the sketcher's Courtyard as the wave map it came from", () => {
    const { arena, doors } = arenaFromSketch(readSketch(COURTYARD_TEXT));
    const map = WAVE_MAPS.courtyard;
    expect([arena.width, arena.depth]).toEqual([map.width, map.depth]);
    expect(arena.playerStart.position).toEqual(map.playerStart.position);
    const boxes = (list: typeof map.pillars): string[] =>
      list.map((b) => `${key(b.center.x, b.center.z)} ${b.width}x${b.depth}`).sort();
    expect(boxes(arena.pillars)).toEqual(boxes(map.pillars));
    expect(boxes(arena.crates)).toEqual(boxes(map.crates));
    const gates = (list: typeof map.gates): string[] =>
      list.map((g) => `${key(g.position.x, g.position.z)} ${g.heading.toFixed(3)}`).sort();
    expect(gates(arena.gates)).toEqual(gates(map.gates));
    expect(arena.innerWalls).toEqual([]);
    expect(doors).toHaveLength(4);
  });

  it('turns each facing into the heading a tank coming in would have', () => {
    const facings = ['+z', '+x', '-z', '-x'] as const;
    const sketch: RoomSketch = {
      ...square(10),
      gates: facings.map((faces) => ({ x: 0, z: 0, faces })),
    };
    const headings = arenaFromSketch(sketch).arena.gates.map((g) => g.heading);
    expect(headings).toEqual([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
  });

  it('fills the corners an L shape lacks with inner walls, centered on its outline', () => {
    const sketch: RoomSketch = {
      ...square(10),
      floor: [
        { l: -10, r: 10, b: -10, t: 10 },
        { l: 10, r: 20, b: -3, t: 3 },
      ],
      start: { x: 15, z: 0 },
    };
    const { arena } = arenaFromSketch(sketch);
    expect([arena.width, arena.depth]).toEqual([30, 20]);
    // The outline's middle is x = 5 in the sketch, so everything moves 5 left.
    expect(arena.playerStart.position.x).toBe(10);
    expect(arena.gates[0]?.position.x).toBe(5);
    const walls = (arena.innerWalls ?? []).map(
      (w) => `${key(w.center.x, w.center.z)} ${w.width}x${w.depth}`,
    );
    expect(walls.sort()).toEqual(['10.00,-6.50 10x7', '10.00,6.50 10x7']);
  });

  it('makes a hole cut in the middle one solid block', () => {
    const sketch: RoomSketch = { ...square(10), cut: [{ l: -2, r: 2, b: -3, t: 1 }] };
    const { arena } = arenaFromSketch(sketch);
    const walls = (arena.innerWalls ?? []).map(
      (w) => `${key(w.center.x, w.center.z)} ${w.width}x${w.depth}`,
    );
    expect(walls).toEqual(['0.00,-1.00 4x4']);
  });

  it('covers every cell off the floor exactly once, however the floor is drawn', () => {
    const sketch: RoomSketch = {
      ...square(6),
      floor: [
        { l: -6, r: 6, b: -2, t: 2 },
        { l: -2, r: 2, b: -6, t: 6 },
        { l: 4, r: 6, b: 3, t: 6 },
      ],
      cut: [{ l: -1, r: 1, b: -1, t: 1 }],
    };
    const { arena } = arenaFromSketch(sketch);
    const covered = new Map<string, number>();
    for (const w of arena.innerWalls ?? []) {
      for (let x = w.center.x - w.width / 2; x < w.center.x + w.width / 2; x++) {
        for (let z = w.center.z - w.depth / 2; z < w.center.z + w.depth / 2; z++) {
          const k = key(x, z);
          covered.set(k, (covered.get(k) ?? 0) + 1);
        }
      }
    }
    const floorAt = (x: number, z: number): boolean => {
      const inRect = (r: { l: number; r: number; b: number; t: number }): boolean =>
        x >= r.l && x < r.r && z >= r.b && z < r.t;
      return sketch.floor.some(inRect) && !sketch.cut.some(inRect);
    };
    for (let x = -6; x < 6; x++) {
      for (let z = -6; z < 6; z++) {
        expect(covered.get(key(x, z)) ?? 0, `cell ${x},${z}`).toBe(floorAt(x, z) ? 0 : 1);
      }
    }
  });

  it('refuses text with no layout in it', () => {
    expect(() => readSketch('Hardpoint room v2: nothing here')).toThrow(/No room layout/);
  });
});
