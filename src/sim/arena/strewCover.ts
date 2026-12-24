import type { Rng } from '../core/Rng';
import { Vec2 } from '../core/Vec2';
import { CONCRETE } from '../defs/concrete';
import type { BoxDef, ConcretePiece } from './ArenaDef';
import type { CoverDef } from './FloorDef';
import type { ConcreteKind } from './Prop';

export interface RoomCover {
  readonly pillars: readonly BoxDef[];
  readonly crates: readonly BoxDef[];
  /** Concrete pieces (a wall's blocks one by one), and how many barriers and walls they make. */
  readonly concrete: readonly ConcretePiece[];
  readonly concreteSpots: number;
}

/** What one pair's piece is, and how big. */
interface Choice {
  readonly kind: 'pillar' | 'crate' | ConcreteKind;
  readonly size: { readonly width: number; readonly depth: number };
  /** A wall: blocks along x (or z), this many. */
  readonly blocks?: { readonly alongX: boolean; readonly count: number };
}

/** Places tried for one piece before it is given up. */
const PLACE_TRIES = 10;

/**
 * Strews pillars and crates over a room, each with a twin on the other side,
 * so it looks laid out rather than scattered. Pieces keep `gap` from each
 * other and the walls, and stay clear of `entries` (doorways and gates).
 */
export function strewCover(
  rng: Rng,
  room: BoxDef,
  entries: readonly Vec2[],
  def: CoverDef,
): RoomCover {
  const symmetry = def.symmetry ?? (rng.chance(0.5) ? 'mirror' : 'turn');
  const pillars: BoxDef[] = [];
  const crates: BoxDef[] = [];
  const concrete: ConcretePiece[] = [];
  /** Each concrete barrier or whole wall, for spacing (its blocks touch each other). */
  const concreteSpots: BoxDef[] = [];
  const free = (piece: BoxDef): boolean =>
    insideBy(piece, room, def.gap) &&
    entries.every((entry) => distanceTo(entry, piece) >= def.entryClear) &&
    [...pillars, ...crates, ...concreteSpots].every((other) => gapBetween(piece, other) >= def.gap);

  // One piece in the middle, half the time: it splits the room into lanes.
  if (rng.chance(0.5)) {
    const size = rng.pick(def.pillarSizes);
    const middle = { center: room.center, ...size };
    if (free(middle)) {
      pillars.push(middle);
    }
  }
  const pairs = rng.int(def.pairs[0], def.pairs[1]);
  for (let i = 0; i < pairs; i++) {
    const choice = choose(rng, def);
    const { size } = choice;
    for (let attempt = 0; attempt < PLACE_TRIES; attempt++) {
      const offset = new Vec2(
        rng.range(-room.width / 2, room.width / 2),
        rng.range(-room.depth / 2, room.depth / 2),
      );
      const piece = { center: room.center.add(offset), ...size };
      const twinOffset = new Vec2(-offset.x, symmetry === 'mirror' ? offset.z : -offset.z);
      const twin = { center: room.center.add(twinOffset), ...size };
      if (free(piece) && free(twin) && gapBetween(piece, twin) >= def.gap) {
        if (choice.kind === 'pillar' || choice.kind === 'crate') {
          (choice.kind === 'pillar' ? pillars : crates).push(piece, twin);
        } else {
          concreteSpots.push(piece, twin);
          concrete.push(...concreteOf(choice, piece), ...concreteOf(choice, twin));
        }
        break;
      }
    }
  }
  return { pillars, crates, concrete, concreteSpots: concreteSpots.length };
}

/** Every box of a room's cover: pillars, crates and each concrete piece. */
export function coverBoxes(cover: RoomCover): BoxDef[] {
  return [...cover.pillars, ...cover.crates, ...cover.concrete.map((piece) => piece.box)];
}

/**
 * A pair's piece: a crate, or solid cover: a pillar, or (with `def.concrete`)
 * concrete instead, a barrier or a wall lying along x or z. Without concrete
 * the random numbers drawn are as before, so layouts stay the same.
 */
function choose(rng: Rng, def: CoverDef): Choice {
  if (!rng.chance(def.pillarShare)) {
    return { kind: 'crate', size: { width: def.crateSize, depth: def.crateSize } };
  }
  const { concrete } = def;
  if (concrete === undefined || !rng.chance(concrete.share)) {
    return { kind: 'pillar', size: rng.pick(def.pillarSizes) };
  }
  const alongX = rng.chance(0.5);
  const wall = rng.chance(concrete.walls);
  const kind: ConcreteKind = wall ? 'concreteWall' : 'concreteBarrier';
  const piece = CONCRETE.pieces[kind];
  const count = wall ? rng.int(CONCRETE.wallBlocks[0], CONCRETE.wallBlocks[1]) : 1;
  const length = piece.length * count;
  const size = alongX
    ? { width: length, depth: piece.thickness }
    : { width: piece.thickness, depth: length };
  return { kind, size, blocks: { alongX, count } };
}

/** A barrier, or a wall split into its blocks, filling `spot`. */
function concreteOf(choice: Choice, spot: BoxDef): ConcretePiece[] {
  if (choice.kind === 'pillar' || choice.kind === 'crate' || choice.blocks === undefined) {
    return [];
  }
  const { alongX, count } = choice.blocks;
  const kind = choice.kind;
  const length = (alongX ? spot.width : spot.depth) / count;
  return Array.from({ length: count }, (_, i) => {
    const along = (i - (count - 1) / 2) * length;
    const center = spot.center.add(alongX ? new Vec2(along, 0) : new Vec2(0, along));
    const box = alongX
      ? { center, width: length, depth: spot.depth }
      : { center, width: spot.width, depth: length };
    return { kind, box };
  });
}

function insideBy(piece: BoxDef, room: BoxDef, margin: number): boolean {
  const { x, z } = piece.center.sub(room.center);
  return (
    Math.abs(x) + piece.width / 2 + margin <= room.width / 2 &&
    Math.abs(z) + piece.depth / 2 + margin <= room.depth / 2
  );
}

/** Space between two boxes (u); 0 if they touch or overlap. */
function gapBetween(a: BoxDef, b: BoxDef): number {
  const dx = Math.abs(a.center.x - b.center.x) - (a.width + b.width) / 2;
  const dz = Math.abs(a.center.z - b.center.z) - (a.depth + b.depth) / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
}

function distanceTo(point: Vec2, box: BoxDef): number {
  return gapBetween({ center: point, width: 0, depth: 0 }, box);
}
