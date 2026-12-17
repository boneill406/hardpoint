import type { FloorPlanDef } from '../arena/FloorDef';
import type { EncounterDef } from '../modes/EncounterDef';
import type { RoomClearDef } from '../modes/RoomClearMode';
import { HEAVY, LIGHT, SCOUT_CAR } from './enemies';
import { PLAYER_TANK } from './vehicles';
import { SLICE_WAVES } from './waves';

// Room-clearing mode (post-slice, `?mode=rooms`): how floors are generated and
// what is in them. Starting values for playing with.

export const ROOM_FLOOR: FloorPlanDef = {
  rooms: 7,
  grid: { cols: 3, rows: 4 },
  // 1.6 × the floor of the first rooms (32 × 26), which left no distance to use cover in (P66, Brendan).
  room: { width: 40, depth: 34 },
  wall: { thickness: 1, height: 2 },
  doorWidth: 6,
  loopChance: 0.35,
  gatesPerRoom: 4,
  cover: {
    pairs: [6, 10],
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
  // Armor each fight should cost a player who has 100 and gets 25 back per room
  // (P63): 210 over six fights, about what the slice's waves, used before, came
  // to. The soak pilot wins as often as it did with those (a last room of 70: hardly ever).
  difficulty: { first: 8, last: 62 },
};

/** What a room's fight can be made of (P63). Starting values for playing with. */
export const ROOM_ENCOUNTERS: EncounterDef = {
  squads: [
    { enemies: [LIGHT], from: 'one-gate' },
    { enemies: [LIGHT, LIGHT], from: 'one-gate' },
    { enemies: [LIGHT, LIGHT, LIGHT], from: 'spread' },
    { enemies: [SCOUT_CAR], from: 'one-gate' },
    { enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
    { enemies: [HEAVY], from: 'one-gate' },
    { enemies: [HEAVY], from: 'one-gate' },
  ],
  groups: [1, 4],
  gap: [3, 10],
  mostEnemies: 6,
  // Two heavies beat the soak pilot nearly every time, however far apart (P60).
  mostOf: [
    { enemy: HEAVY, count: 1 },
    { enemy: SCOUT_CAR, count: 4 },
  ],
  tolerance: 0.1,
  leeway: 4,
  tries: 2000,
};

/** The slice's timing, with its own generated fights. */
export const ROOM_RUN: RoomClearDef = {
  player: PLAYER_TANK,
  timing: { ...SLICE_WAVES.timing, banner: 1.5 },
  slots: SLICE_WAVES.slots,
  encounters: ROOM_ENCOUNTERS,
  repair: 0.25,
  enterDepth: 3.5,
};
