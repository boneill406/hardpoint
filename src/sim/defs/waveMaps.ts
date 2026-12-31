import type { ArenaDef, BoxDef, GateDef } from '../arena/ArenaDef';
import { arenaFromSketch, type RoomSketch } from '../arena/arenaFromSketch';
import { Vec2 } from '../core/Vec2';

/**
 * Hand-made arenas for wave runs (`?map=`), from the room sketcher: rooms of
 * rooms mode's size (`ROOM_FLOOR.room`, 40 × 34), each enemy gate where the
 * sketcher marks one, and you starting where it puts "You". The first six are
 * the sketcher's own rooms as it starts them; the next three Brendan drew on
 * its blank room (2026-12-24); Alcoves is his too, with its own size and gates
 * (`ALCOVES`). Without `?map=`, each run's cover is generated
 * (`WAVE_ARENA`).
 */
export const WAVE_MAP_NAMES = [
  'courtyard',
  'two-lanes',
  'staggered-walls',
  'big-block',
  'pillar-forest',
  'three-halls',
  'center-block',
  'twin-blocks',
  'corridors',
  'alcoves',
] as const;
export type WaveMapName = (typeof WAVE_MAP_NAMES)[number];

/** The sketcher's room: its floor, walls and where you start. */
const ROOM = { width: 40, depth: 34, start: new Vec2(0, -13) } as const;
/** The sketcher's enemy gates: 13.2 u either side of the middle of the long walls, 11.22 u of the short ones. */
const GATE_ALONG = { long: 13.2, short: 11.22 } as const;
/** Crates are the sketcher's 1.5 u, as everywhere (`CRATE` in `arenas`). */
const CRATE = 1.5;

const pillar = (x: number, z: number, width: number, depth: number): BoxDef => ({
  center: new Vec2(x, z),
  width,
  depth,
});
const crate = (x: number, z: number): BoxDef => pillar(x, z, CRATE, CRATE);
/** `make` at each corner: (1, 1), (−1, 1), (1, −1), (−1, −1). */
const four = (make: (a: number, b: number) => BoxDef): BoxDef[] => [
  make(1, 1),
  make(-1, 1),
  make(1, -1),
  make(-1, -1),
];
/** `make` on the right and on the left. */
const twoSides = (make: (a: number) => BoxDef): BoxDef[] => [make(1), make(-1)];

/** The sketcher's eight gates, each facing into the room. */
function gates(): GateDef[] {
  const top = ROOM.depth / 2;
  const right = ROOM.width / 2;
  const made: GateDef[] = [];
  for (const side of [-1, 1] as const) {
    const name = side < 0 ? 'left' : 'right';
    const lower = side < 0 ? 'lower' : 'upper';
    made.push(
      { name: `top ${name}`, position: new Vec2(side * GATE_ALONG.long, top), heading: Math.PI },
      { name: `bottom ${name}`, position: new Vec2(side * GATE_ALONG.long, -top), heading: 0 },
      {
        name: `right ${lower}`,
        position: new Vec2(right, side * GATE_ALONG.short),
        heading: -Math.PI / 2,
      },
      {
        name: `left ${lower}`,
        position: new Vec2(-right, side * GATE_ALONG.short),
        heading: Math.PI / 2,
      },
    );
  }
  return made;
}

function room(name: string, pillars: BoxDef[], crates: BoxDef[]): ArenaDef {
  return {
    name,
    width: ROOM.width,
    depth: ROOM.depth,
    wall: { thickness: 1, height: 2 },
    playerStart: { position: ROOM.start, heading: 0 },
    gates: gates(),
    pillars,
    crates,
  };
}

/**
 * Brendan's sketch of 2026-12-28, as the sketcher wrote it: a long lane with
 * alcoves off both sides, enemy gates on the alcoves' own walls, and crates
 * set close enough that soldiers fit between them and tanks don't. Changed from
 * his drawing: the crate at (30.25, 5.25) stood 3 u from the lower block, too
 * narrow for a tank, which shut every enemy tank in the east half out, so it is
 * 1.5 u further up; and the gates in the alcoves' corners were 1.5 u from the
 * end wall, where one of two tanks side by side came out inside it, so they are
 * 3 u from it. Made roomier for him on 2026-12-31: the lane 10 u across, not 6,
 * and the alcoves 16 u deep, not 12.
 */
const ALCOVES: RoomSketch = {
  name: 'Alcoves',
  floor: [{ l: -21, r: 48, b: -20, t: 22 }],
  cut: [
    { l: 8, r: 20, b: 6, t: 22 },
    { l: -2, r: 10, b: -20, t: -4 },
    { l: 18, r: 30, b: -20, t: -4 },
    { l: 28, r: 40, b: 6, t: 22 },
    { l: -12, r: 0, b: 6, t: 22 },
  ],
  gates: [
    { x: 40, z: 19, faces: '+x' },
    { x: 10, z: -17, faces: '+x' },
    { x: 18, z: -17, faces: '-x' },
    { x: 48, z: 19, faces: '-x' },
    { x: 20, z: 19, faces: '+x' },
    { x: 28, z: 19, faces: '-x' },
    { x: 8, z: 19, faces: '-x' },
    { x: 0, z: 19, faces: '+x' },
    { x: 30, z: -17, faces: '+x' },
    { x: 48, z: -17, faces: '-x' },
    { x: 39.25, z: -20, faces: '+z' },
  ],
  doors: [
    { x: -16.5, z: 22, faces: '-z' },
    { x: -16.5, z: -20, faces: '+z' },
  ],
  start: { x: -16.5, z: 19.25 },
  pillars: [{ x: -12, z: -9.5, width: 10, depth: 1 }],
  crates: [
    { x: -11.25, z: 3.75 },
    { x: -14.25, z: 5.25 },
    { x: 8.75, z: 5.25 },
    { x: 18.75, z: -3.25 },
    { x: 28.75, z: 5.25 },
    { x: -1.25, z: -3.25 },
    { x: 0.75, z: 6.75 },
    { x: 7.25, z: 13.25 },
    { x: 10.75, z: -4.75 },
    { x: 17.25, z: -4.75 },
    { x: 27.25, z: 6.75 },
    { x: 20.75, z: 13.25 },
    { x: 30.25, z: 5.25 }, // 1.5 lower as drawn
    { x: 30.75, z: -6.25 },
    { x: 33.25, z: 5.25 },
    { x: 39.25, z: 5.25 },
    { x: 35.75, z: -6.25 },
    { x: 37.75, z: 5.25 },
    { x: 40.75, z: 5.25 },
    { x: 39.25, z: 3.75 },
    { x: 47.25, z: -6.25 },
    { x: 42.25, z: -6.25 },
    { x: -12.75, z: 3.75 },
    { x: -14.25, z: 6.75 },
    { x: 15.75, z: -7.75 },
  ],
};

/** `ALCOVES` as an arena, with you facing out of your alcove: a sketch has you facing up, here into the wall. */
function alcoves(): ArenaDef {
  const { arena } = arenaFromSketch(ALCOVES);
  return { ...arena, playerStart: { ...arena.playerStart, heading: Math.PI } };
}

export const WAVE_MAPS: Readonly<Record<WaveMapName, ArenaDef>> = {
  courtyard: room(
    'Courtyard',
    [
      ...four((a, b) => pillar(6.5 * a, 7 * b, 5, 1.5)),
      ...four((a, b) => pillar(8.25 * a, 4.25 * b, 1.5, 4)),
    ],
    [crate(0, 0), ...four((a, b) => crate(14.5 * a, 5 * b))],
  ),
  'two-lanes': room(
    'Two lanes',
    [
      pillar(0, 0, 1.5, 14),
      ...four((a, b) => pillar(7 * a, 8 * b, 3, 3)),
      ...twoSides((a) => pillar(9 * a, 0, 2, 5)),
    ],
    four((a, b) => crate(14 * a, 5 * b)),
  ),
  'staggered-walls': room(
    'Staggered walls',
    [pillar(-7, 9, 7, 1.5), pillar(7, -9, 7, 1.5), pillar(7, 3, 7, 1.5), pillar(-7, -3, 7, 1.5)],
    [crate(-14, 3), crate(14, -3), crate(14, 9), crate(-14, -9)],
  ),
  'big-block': room(
    'Big block',
    [pillar(0, 0, 8, 6), ...four((a, b) => pillar(11 * a, 9 * b, 2, 2))],
    [...twoSides((a) => crate(11 * a, 0)), ...twoSides((a) => crate(0, 9 * a))],
  ),
  'pillar-forest': room(
    'Pillar forest',
    [
      ...four((a, b) => pillar(5.5 * a, 4 * b, 2, 2)),
      ...four((a, b) => pillar(13 * a, 8 * b, 2, 2)),
      ...twoSides((a) => pillar(0, 10 * a, 2, 2)),
      ...twoSides((a) => pillar(11.5 * a, 0, 2, 2)),
    ],
    [],
  ),
  'three-halls': room(
    'Three halls',
    [
      ...four((a, b) => pillar(9.5 * a, 6 * b, 9, 1.5)),
      ...twoSides((a) => pillar(0, 10 * a, 3, 2)),
    ],
    [...twoSides((a) => crate(5 * a, 0)), ...twoSides((a) => crate(12 * a, 0))],
  ),
  // Brendan's, drawn on the sketcher's blank room.
  'center-block': room('Center block', [pillar(0, 0, 15, 15)], []),
  'twin-blocks': room('Twin blocks', [pillar(9, 0, 11, 15), pillar(-9, 0, 11, 15)], []),
  corridors: room(
    'Corridors',
    [
      pillar(8.25, 0, 1, 25),
      pillar(-8.25, 0, 1, 25),
      pillar(13.75, 12, 3, 1),
      pillar(-13.75, 12, 3, 1),
      pillar(14, -11.75, 3, 1),
      pillar(-14, -11.75, 3, 1),
    ],
    [
      crate(-0.75, 0),
      crate(0.75, 0),
      crate(3.5, -5),
      crate(-3.5, -5),
      crate(3.5, 5),
      crate(-3.5, 5),
    ],
  ),
  alcoves: alcoves(),
};
