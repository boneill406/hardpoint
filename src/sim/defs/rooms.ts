import type { FloorPlanDef } from '../arena/FloorDef';
import type { RoomClearDef } from '../modes/RoomClearMode';
import { PLAYER_TANK } from './vehicles';
import { SLICE_WAVES } from './waves';

// Room-clearing mode (post-slice, `?mode=rooms`): how floors are generated and
// what is in them. Starting values for playing with.

export const ROOM_FLOOR: FloorPlanDef = {
  rooms: 7,
  grid: { cols: 3, rows: 4 },
  room: { width: 32, depth: 26 },
  wall: { thickness: 1, height: 2 },
  doorWidth: 6,
  loopChance: 0.35,
  gatesPerRoom: 4,
  cover: {
    pairs: [4, 7],
    pillarShare: 0.4,
    pillarSizes: [
      { width: 2, depth: 2 },
      { width: 1.5, depth: 4 },
      { width: 4, depth: 1.5 },
      { width: 3, depth: 3 },
    ],
    crateSize: 1.5,
    // Tanks need `NAV_GRID.clearance` each side, and the grid rounds up.
    gap: 3.5,
    entryClear: 4.5,
  },
  tiers: SLICE_WAVES.waves.length,
};

/** A room's fight is one of the slice's waves, by the room's tier, so both modes share the same tuning. */
export const ROOM_RUN: RoomClearDef = {
  player: PLAYER_TANK,
  timing: { ...SLICE_WAVES.timing, banner: 1.5 },
  slots: SLICE_WAVES.slots,
  fights: SLICE_WAVES.waves,
  repair: 0.25,
  enterDepth: 3.5,
  gateDistance: 9,
};
