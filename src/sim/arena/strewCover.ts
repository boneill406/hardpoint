import type { Rng } from '../core/Rng';
import { Vec2 } from '../core/Vec2';
import type { BoxDef } from './ArenaDef';
import type { CoverDef } from './FloorDef';

export interface RoomCover {
  readonly pillars: readonly BoxDef[];
  readonly crates: readonly BoxDef[];
}

/** How a room's halves match: left and right, or turned half round. */
type Symmetry = 'mirror' | 'turn';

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
  const symmetry: Symmetry = rng.chance(0.5) ? 'mirror' : 'turn';
  const pillars: BoxDef[] = [];
  const crates: BoxDef[] = [];
  const free = (piece: BoxDef): boolean =>
    insideBy(piece, room, def.gap) &&
    entries.every((entry) => distanceTo(entry, piece) >= def.entryClear) &&
    [...pillars, ...crates].every((other) => gapBetween(piece, other) >= def.gap);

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
    const pillar = rng.chance(def.pillarShare);
    const size = pillar
      ? rng.pick(def.pillarSizes)
      : { width: def.crateSize, depth: def.crateSize };
    for (let attempt = 0; attempt < PLACE_TRIES; attempt++) {
      const offset = new Vec2(
        rng.range(-room.width / 2, room.width / 2),
        rng.range(-room.depth / 2, room.depth / 2),
      );
      const piece = { center: room.center.add(offset), ...size };
      const twinOffset = new Vec2(-offset.x, symmetry === 'mirror' ? offset.z : -offset.z);
      const twin = { center: room.center.add(twinOffset), ...size };
      if (free(piece) && free(twin) && gapBetween(piece, twin) >= def.gap) {
        (pillar ? pillars : crates).push(piece, twin);
        break;
      }
    }
  }
  return { pillars, crates };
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
