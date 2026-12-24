import type { Vec2 } from '../core/Vec2';
import type { ArenaDef, BoxDef } from './ArenaDef';

/**
 * A floor of connected rooms (room-clearing mode): one big arena, plus which
 * part of it is which room. `generateFloor` makes them; a hand-made floor
 * would produce the same shape.
 */
export interface FloorDef {
  /** The whole floor: outer walls, inner walls, all rooms' cover and gates. */
  readonly arena: ArenaDef;
  readonly rooms: readonly RoomDef[];
  readonly doors: readonly DoorDef[];
}

export interface RoomDef {
  /** Its index in `FloorDef.rooms`; 0 is the start. */
  readonly id: number;
  /** Place in the grid of rooms, for the map. */
  readonly col: number;
  readonly row: number;
  readonly center: Vec2;
  readonly width: number;
  readonly depth: number;
  /** How hard its fight should be, as the armor it is expected to cost (`fightScore`); 0: no fight (the start room). */
  readonly difficulty: number;
  /** Names of the gates enemies come out of here (`ArenaDef.gates`). */
  readonly gates: readonly string[];
}

export interface DoorDef {
  readonly id: number;
  /** The two rooms it joins, by id. */
  readonly rooms: readonly [number, number];
  /** The doorway it fills when shut. */
  readonly box: BoxDef;
}

/** How to generate a floor (rule 8: content is data). Sizes in u. */
export interface FloorPlanDef {
  /** Rooms, the start included. */
  readonly rooms: number;
  /** The most rooms across and up. */
  readonly grid: { readonly cols: number; readonly rows: number };
  readonly room: { readonly width: number; readonly depth: number };
  readonly wall: { readonly thickness: number; readonly height: number };
  readonly doorWidth: number;
  /** Chance that two neighbors the layout didn't already join get a door too: loops, so there are ways round. */
  readonly loopChance: number;
  readonly gatesPerRoom: number;
  readonly cover: CoverDef;
  /** The difficulty of the first room's fight and the last's; rooms between rise evenly, from the start outward. */
  readonly difficulty: { readonly first: number; readonly last: number };
}

export type CoverSymmetry = 'mirror' | 'turn';

/** How a room's cover is strewn: pieces are placed with a mirror twin, so rooms look designed. */
export interface CoverDef {
  /** Pieces tried for each half of the room (few find no place). */
  readonly pairs: readonly [number, number];
  /** Share of pieces that are pillars; the rest are crates. */
  readonly pillarShare: number;
  readonly pillarSizes: readonly { readonly width: number; readonly depth: number }[];
  readonly crateSize: number;
  /** Between pieces, so the widest tank drives through. */
  readonly gap: number;
  /** How a room's halves match: left and right, or turned half round. Either, if left out. */
  readonly symmetry?: CoverSymmetry;
  /** Kept clear in front of doors and gates. */
  readonly entryClear: number;
  /** Concrete in place of some pillars (concrete plan D3); none if left out. */
  readonly concrete?: ConcreteCoverDef;
}

/** How much of a room's solid cover is concrete, and of what kind. */
export interface ConcreteCoverDef {
  /** Of the pairs that would be pillars, the share that are concrete instead. */
  readonly share: number;
  /** Of those, the share that are walls; the rest are barriers. */
  readonly walls: number;
}
