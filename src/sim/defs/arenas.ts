import type { ArenaDef, BoxDef, ConcretePiece } from '../arena/ArenaDef';
import type { ArenaPlanDef } from '../arena/generateArena';
import { Vec2 } from '../core/Vec2';
import type { PropKind } from '../arena/Prop';
import { CONCRETE } from './concrete';

// Arena layouts (GDD §6). The slice arena: 46 × 46, mirror-symmetric left/right,
// player start bottom-center, gates left, right and top. Starting layout for
// playtesting; tests in tests/sim/defs/arenas.test.ts guard its invariants.

/** Cover-sized crate (u). Smaller than a tank, so it hides a hull but not a turret. */
const CRATE = 1.5;

function box(x: number, z: number, width: number, depth: number): BoxDef {
  return { center: new Vec2(x, z), width, depth };
}

function crate(x: number, z: number): BoxDef {
  return box(x, z, CRATE, CRATE);
}

/**
 * How tall cover stands (u). Pillars stand above a tank; crates hide a hull
 * but not a turret. The sim is flat, but lobbed shots must clear cover
 * (weapons design §10), so the heights the renderer draws live here.
 */
export const PROP_HEIGHT: Readonly<Record<PropKind, number>> = {
  pillar: 2.5,
  crate: 1.1,
  // Walker spike: a placed barricade is crate height (Brendan): you shoot over it, lobs clear it.
  barricade: 1.1,
  // As tall as the walls it stands between.
  door: 2,
  // Wrecks plan W1: a burnt-out hull is crate height, so lobs fly over it.
  wreck: 1.1,
  // Concrete plan D1: a barrier lobs fly over; a wall as tall as the arena's.
  concreteBarrier: CONCRETE.pieces.concreteBarrier.height,
  concreteWall: CONCRETE.pieces.concreteWall.height,
};

export const SLICE_ARENA: ArenaDef = {
  name: 'Slice arena',
  width: 46,
  depth: 46,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: new Vec2(0, -19), heading: 0 },
  gates: [
    { name: 'left', position: new Vec2(-23, 4), heading: Math.PI / 2 },
    { name: 'right', position: new Vec2(23, 4), heading: -Math.PI / 2 },
    { name: 'top', position: new Vec2(0, 23), heading: -Math.PI },
  ],
  pillars: [
    box(0, 2, 3, 3), // center: splits the arena into left and right lanes
    box(-9, -6, 2, 2),
    box(9, -6, 2, 2),
    box(-14, 8, 1.5, 5), // long side walls: cover from the side gates
    box(14, 8, 1.5, 5),
    box(-6, 14, 4, 1.5), // long top walls: cover from the top gate
    box(6, 14, 4, 1.5),
  ],
  crates: [
    crate(-4, -12),
    crate(4, -12),
    crate(-12, -16),
    crate(12, -16),
    crate(-16, -10),
    crate(16, -10),
    crate(0, -5),
    crate(-10, 0),
    crate(10, 0),
    crate(-4, 7),
    crate(4, 7),
    crate(0, 12),
    crate(-18, 16),
    crate(18, 16),
  ],
};

/**
 * The sandbox's arena (`?mode=sandbox`): the slice arena with concrete to try
 * (concrete plan D3): a barrier each side of the start, and a wall of three
 * blocks down each side, below the side gates and clear of the dummies.
 */
export const SANDBOX_ARENA: ArenaDef = {
  ...SLICE_ARENA,
  name: 'Sandbox arena',
  concrete: [
    concreteBarrier(-6.5, -17.5),
    concreteBarrier(6.5, -17.5),
    ...concreteWall(-19, -4, 3),
    ...concreteWall(19, -4, 3),
  ],
};

function concreteBarrier(x: number, z: number): ConcretePiece {
  const { length, thickness } = CONCRETE.pieces.concreteBarrier;
  return { kind: 'concreteBarrier', box: box(x, z, length, thickness) };
}

/** A wall of `blocks` running along z, centered on (`x`, `z`). */
function concreteWall(x: number, z: number, blocks: number): ConcretePiece[] {
  const { length, thickness } = CONCRETE.pieces.concreteWall;
  return Array.from({ length: blocks }, (_, i) => ({
    kind: 'concreteWall',
    box: box(x, z + (i - (blocks - 1) / 2) * length, thickness, length),
  }));
}

/** How each wave run's arena is laid out (P65; GDD §6): the slice arena's room, with cover of its own. */
export const WAVE_ARENA: ArenaPlanDef = {
  base: SLICE_ARENA,
  cover: {
    pairs: [10, 11],
    pillarShare: 0.33,
    pillarSizes: [
      { width: 2, depth: 2 },
      { width: 3, depth: 3 },
      { width: 1.5, depth: 5 },
      { width: 4, depth: 1.5 },
    ],
    crateSize: CRATE,
    // As in rooms mode: enemy routes round up, and at 3 a scout could wedge itself between crates (P65).
    gap: 3.5,
    // The side gates must be equally hard to hold off.
    symmetry: 'mirror',
    entryClear: 5,
    // Concrete plan D3: half the solid cover is concrete, half of that walls.
    concrete: { share: 0.5, walls: 0.5 },
  },
  pillars: [6, 8],
  crates: [12, 16],
  coverWithin: 10,
  tries: 1000,
};
