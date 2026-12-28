import type { ArenaDef, BoxDef } from '../sim/arena/ArenaDef';
import { generateArena } from '../sim/arena/generateArena';
import { Rng } from '../sim/core/Rng';
import { NAV_GRID } from '../sim/defs/ai';
import { COOP_ARENA, WAVE_ARENA } from '../sim/defs/arenas';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../sim/defs/waveMaps';

/** How much of a map's floor its cover takes, in three words (menus plan step 5). */
export type CoverLevel = 'open' | 'some cover' | 'dense';

/** `coverShare`s at which a map stops being open, then becomes dense (Center block 0.19, Corridors 0.52). */
export const COVER_LEVELS = { some: 0.3, dense: 0.46 } as const;

/** One map on the map browser: what the wave run's `map` option takes, with what the card shows. */
export interface MapCard {
  /** The `map` option's value. */
  readonly id: string;
  readonly name: string;
  /** Drawn on the card: the map itself, or for generated cover one such run. */
  readonly arena: ArenaDef;
  readonly gates: number;
  readonly cover: CoverLevel;
  /** A line about it, for a map not the same every run. */
  readonly note?: string;
}

/** The seed of the generated arena the "Generated" card shows: a typical one, the same each time. */
const SAMPLE_SEED = 1;

/**
 * The maps a wave run can be played on, in the dev panel's order: first the
 * one with nothing picked (cover generated each run; in co-op, the co-op
 * arena), then the room sketcher's rooms (`WAVE_MAPS`).
 */
export function mapCards(coop: boolean): MapCard[] {
  const first: MapCard = coop
    ? card('generated', 'Co-op arena', COOP_ARENA)
    : {
        ...card(
          'generated',
          'Generated',
          generateArena(new Rng(SAMPLE_SEED), WAVE_ARENA, NAV_GRID),
        ),
        note: 'New cover each run',
      };
  return [first, ...WAVE_MAP_NAMES.map((id) => card(id, WAVE_MAPS[id].name, WAVE_MAPS[id]))];
}

/** A map's size, gates and cover in words: the browser's line on the highlighted card. */
export function mapDetails(map: MapCard): string {
  const { width, depth } = map.arena;
  const parts = [`${width} × ${depth}`, `${map.gates} gates`, map.cover];
  return [...parts, ...(map.note === undefined ? [] : [map.note])].join(' · ');
}

/** How near (u) cover must be for a spot to count as covered: a hull's length, about. */
export const COVER_REACH = 3;

/** The spacing (u) of the spots `coverShare` samples. */
const SAMPLE_STEP = 1;

/**
 * How much of the open floor is within `COVER_REACH` of cover (pillars,
 * crates, inner walls), 0..1: spread-out cover counts for more than one big
 * block, as it does in a fight.
 */
export function coverShare(arena: ArenaDef): number {
  const boxes: readonly BoxDef[] = [...arena.pillars, ...arena.crates, ...(arena.innerWalls ?? [])];
  let open = 0;
  let near = 0;
  for (let x = -arena.width / 2 + SAMPLE_STEP / 2; x < arena.width / 2; x += SAMPLE_STEP) {
    for (let z = -arena.depth / 2 + SAMPLE_STEP / 2; z < arena.depth / 2; z += SAMPLE_STEP) {
      const gaps = boxes.map((box) => gapTo(box, x, z));
      if (gaps.some((gap) => gap === 0)) {
        continue; // inside cover
      }
      open++;
      if (gaps.some((gap) => gap <= COVER_REACH)) {
        near++;
      }
    }
  }
  return open === 0 ? 0 : near / open;
}

export function coverLevel(arena: ArenaDef): CoverLevel {
  const share = coverShare(arena);
  return share < COVER_LEVELS.some ? 'open' : share < COVER_LEVELS.dense ? 'some cover' : 'dense';
}

/** How far a point is from a box (0 inside it); boxes turned by a heading are measured as if square. */
function gapTo(box: BoxDef, x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - box.center.x) - box.width / 2);
  const dz = Math.max(0, Math.abs(z - box.center.z) - box.depth / 2);
  return Math.hypot(dx, dz);
}

function card(id: string, name: string, arena: ArenaDef): MapCard {
  return { id, name, arena, gates: arena.gates.length, cover: coverLevel(arena) };
}
