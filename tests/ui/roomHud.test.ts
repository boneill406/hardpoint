import { describe, expect, it } from 'vitest';
import type { FloorDef, RoomDef } from '../../src/sim/arena/FloorDef';
import { Vec2 } from '../../src/sim/core/Vec2';
import { SLICE_ARENA } from '../../src/sim/defs/arenas';
import type { RoomStatus } from '../../src/sim/modes/RoomClearMode';
import { roomMapState } from '../../src/ui/roomHud';
import { runHudState } from '../../src/ui/waveHud';

function status(over: Partial<RoomStatus>): RoomStatus {
  return {
    kind: 'rooms',
    phase: 'exploring',
    cleared: 1,
    fights: 3,
    enemiesLeft: 0,
    difficulty: 30,
    justCleared: false,
    room: 1,
    clearedRooms: [0, 1],
    ...over,
  };
}

const room = (id: number, col: number, row: number): RoomDef => ({
  id,
  col,
  row,
  center: new Vec2(col * 10, row * 10),
  width: 10,
  depth: 10,
  difficulty: id === 0 ? 0 : 10,
  gates: [],
});
const box = { center: new Vec2(0, 0), width: 1, depth: 1 };
/** A line of four rooms along the bottom: 0 – 1 – 2 – 3. */
const FLOOR: FloorDef = {
  arena: SLICE_ARENA,
  rooms: [room(0, 0, 0), room(1, 1, 0), room(2, 2, 0), room(3, 2, 1)],
  doors: [
    { id: 0, rooms: [0, 1], box },
    { id: 1, rooms: [1, 2], box },
    { id: 2, rooms: [2, 3], box },
  ],
};

describe('runHudState in the room-clearing mode', () => {
  it('counts rooms, and enemies only while a room is being fought for', () => {
    expect(runHudState(status({})).wave).toBe('Rooms 1 / 3');
    expect(runHudState(status({})).enemies).toBeUndefined();
    expect(runHudState(status({ phase: 'fighting', enemiesLeft: 4 })).enemies).toBe('4');
  });

  it('announces the doors shutting, a room cleared, and the end', () => {
    expect(runHudState(status({ phase: 'locked' })).banner?.text).toBe('DOORS LOCKED');
    expect(runHudState(status({ justCleared: true })).banner?.text).toBe('ROOM CLEARED');
    expect(runHudState(status({})).banner).toBeUndefined();
    expect(runHudState(status({ phase: 'victory' })).banner?.tone).toBe('good');
    expect(runHudState(status({ phase: 'defeat' })).banner?.tone).toBe('bad');
  });
});

describe('roomMapState', () => {
  it('shows cleared rooms and the ones beside them, and hides the rest', () => {
    const { rooms } = roomMapState(FLOOR, status({}));
    expect(rooms.map(({ state }) => state)).toEqual(['cleared', 'cleared', 'next', 'unknown']);
    expect(rooms.filter(({ here }) => here).map(({ id }) => id)).toEqual([1]);
  });

  it('draws only doors on cleared rooms, shut while the room they are on is fought for', () => {
    expect(roomMapState(FLOOR, status({})).doors.map(({ open }) => open)).toEqual([true, true]);
    const fighting = roomMapState(FLOOR, status({ phase: 'fighting', room: 2 }));
    expect(fighting.rooms[2]?.state).toBe('fighting');
    expect(fighting.doors.map(({ open }) => open)).toEqual([true, false]);
  });

  it("draws a fought-for room's doors open when they stay open (the campaign's open doors)", () => {
    const open = roomMapState(FLOOR, {
      ...status({ phase: 'fighting', room: 2 }),
      doorsStayOpen: true,
    });
    expect(open.doors.map(({ open: isOpen }) => isOpen)).toEqual([true, true]);
  });
});
