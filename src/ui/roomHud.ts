import type { FloorDef } from '../sim/arena/FloorDef';
import type { RoomStatus } from '../sim/modes/RoomClearMode';
import type { WaveHudState } from './waveHud';

/** The run line and banner in the room-clearing mode, in the same shape as the wave mode's. */
export function roomHudState(status: RoomStatus): WaveHudState {
  const { phase, cleared, fights, enemiesLeft } = status;
  const fighting = phase === 'locked' || phase === 'fighting';
  return {
    wave: `Rooms ${cleared} / ${fights}`,
    enemies: fighting ? String(enemiesLeft) : undefined,
    countdown: phase === 'exploring' ? 'Find the next room' : undefined,
    banner: bannerFor(status),
  };
}

function bannerFor({ phase, justCleared }: RoomStatus): WaveHudState['banner'] {
  switch (phase) {
    case 'locked':
      return { text: 'DOORS LOCKED', tone: 'info' };
    case 'victory':
      return { text: 'FLOOR CLEARED', tone: 'good' };
    case 'defeat':
      return { text: 'DESTROYED', tone: 'bad' };
    case 'exploring':
      return justCleared ? { text: 'ROOM CLEARED', tone: 'good' } : undefined;
    case 'fighting':
      return undefined;
  }
}

/** One room on the map. `next`: not cleared, but a door to it is open. `unknown`: not found yet. */
export interface MapRoom {
  readonly id: number;
  readonly col: number;
  readonly row: number;
  readonly state: 'cleared' | 'fighting' | 'next' | 'unknown';
  readonly here: boolean;
}

/** A door on the map, between two grid places. */
export interface MapDoor {
  readonly from: { readonly col: number; readonly row: number };
  readonly to: { readonly col: number; readonly row: number };
  readonly open: boolean;
}

export interface RoomMapState {
  readonly cols: number;
  readonly rows: number;
  readonly rooms: readonly MapRoom[];
  /** Only doors on a room you have been in. */
  readonly doors: readonly MapDoor[];
}

/** What the map shows: only rooms you have cleared and the ones beside them, so there is something to find. */
export function roomMapState(floor: FloorDef, status: RoomStatus): RoomMapState {
  const cleared = new Set(status.clearedRooms);
  const fighting = status.phase === 'locked' || status.phase === 'fighting';
  const beside = new Set(
    floor.doors.flatMap(({ rooms: [a, b] }) => [
      ...(cleared.has(a) ? [b] : []),
      ...(cleared.has(b) ? [a] : []),
    ]),
  );
  const rooms = floor.rooms.map(({ id, col, row }): MapRoom => {
    const here = id === status.room;
    const state = cleared.has(id)
      ? 'cleared'
      : fighting && here
        ? 'fighting'
        : beside.has(id)
          ? 'next'
          : 'unknown';
    return { id, col, row, state, here };
  });
  const doors = floor.doors.flatMap(({ rooms: [a, b] }): MapDoor[] => {
    const from = floor.rooms[a];
    const to = floor.rooms[b];
    if (from === undefined || to === undefined || !(cleared.has(a) || cleared.has(b))) {
      return [];
    }
    const shut =
      fighting && status.doorsStayOpen !== true && (a === status.room || b === status.room);
    return [{ from, to, open: !shut }];
  });
  return {
    cols: Math.max(...floor.rooms.map((room) => room.col)) + 1,
    rows: Math.max(...floor.rooms.map((room) => room.row)) + 1,
    rooms,
    doors,
  };
}
