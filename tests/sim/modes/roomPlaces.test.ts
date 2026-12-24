import { describe, expect, it } from 'vitest';
import { Arena } from '../../../src/sim/arena/Arena';
import { generateFloor } from '../../../src/sim/arena/generateFloor';
import { Prop } from '../../../src/sim/arena/Prop';
import { Rng } from '../../../src/sim/core/Rng';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { World } from '../../../src/sim/core/World';
import { EventBus } from '../../../src/sim/core/EventBus';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { HEAVY, LIGHT, RIFLE_SQUAD, SCOUT_CAR } from '../../../src/sim/defs/enemies';
import { ROOM_FLOOR, ROOM_RUN } from '../../../src/sim/defs/rooms';
import { closestPointOnHull } from '../../../src/sim/combat/splash';
import { roomPlaces } from '../../../src/sim/modes/roomPlaces';

const floor = generateFloor(new Rng(4), ROOM_FLOOR, NAV_GRID);
const arena = new Arena(floor.arena);
const world = new World(new EventBus<SimEvents>());
arena.spawnProps(world);
const props = world.ofType(Prop);
const room = floor.rooms.find((candidate) => candidate.difficulty > 0);
if (room === undefined) {
  throw new Error('no fight room');
}
const slots = ROOM_RUN.slots;
/** Just inside the room's left wall, as if come in through a door there. */
const player = room.center.add(new Vec2(-room.width / 2 + 3.5, 0));
const enemies = [HEAVY, LIGHT, SCOUT_CAR, RIFLE_SQUAD, LIGHT];

describe('roomPlaces', () => {
  const places = roomPlaces(
    new Rng(9),
    room,
    enemies,
    player,
    { arena, props, vehicles: [] },
    slots,
  );

  it('puts every enemy inside the room, away from you and from each other', () => {
    const spots = places.map((place) => place?.position);
    for (const spot of spots) {
      expect(spot).toBeDefined();
      if (spot === undefined) continue;
      const { x, z } = spot.sub(room.center);
      expect(Math.abs(x)).toBeLessThanOrEqual(room.width / 2 - slots.inset);
      expect(Math.abs(z)).toBeLessThanOrEqual(room.depth / 2 - slots.inset);
      expect(spot.distanceTo(player)).toBeGreaterThanOrEqual(slots.playerDistance);
      for (const other of spots) {
        if (other !== undefined && other !== spot) {
          expect(other.distanceTo(spot)).toBeGreaterThanOrEqual(slots.clearance);
        }
      }
    }
  });

  it('keeps each clear of cover by its own size', () => {
    places.forEach((place, i) => {
      const hull = enemies[i]?.vehicle.hull;
      if (place === undefined || hull === undefined) return;
      const reach = Math.hypot(hull.length, hull.width) / 2;
      for (const prop of props) {
        const box = { width: prop.size.width, length: prop.size.depth };
        const nearest = closestPointOnHull(box, prop.transform, place.position);
        expect(nearest.distanceTo(place.position)).toBeGreaterThanOrEqual(reach);
      }
    });
  });

  it('stands them across the room from where you came in, facing you', () => {
    for (const place of places) {
      if (place === undefined) continue;
      expect(place.position.x).toBeGreaterThan(room.center.x - room.width / 4);
      const toward = player.sub(place.position).heading();
      expect(
        Math.abs(Math.atan2(Math.sin(toward - place.heading), Math.cos(toward - place.heading))),
      ).toBeLessThan(1e-9);
    }
  });

  it('is the same for the same seed, and differs for another', () => {
    const again = roomPlaces(
      new Rng(9),
      room,
      enemies,
      player,
      { arena, props, vehicles: [] },
      slots,
    );
    const other = roomPlaces(
      new Rng(10),
      room,
      enemies,
      player,
      { arena, props, vehicles: [] },
      slots,
    );
    const where = (list: typeof places): string =>
      list.map((place) => `${place?.position.x},${place?.position.z}`).join(';');
    expect(where(again)).toBe(where(places));
    expect(where(other)).not.toBe(where(places));
  });

  it('leaves out an enemy with no room for it anywhere', () => {
    const crowd = Array.from({ length: 80 }, () => HEAVY);
    const crowded = roomPlaces(
      new Rng(1),
      room,
      crowd,
      player,
      { arena, props, vehicles: [] },
      slots,
    );
    expect(crowded.some((place) => place === undefined)).toBe(true);
    expect(crowded[0]).toBeDefined();
  });

  it('keeps clear of a door shut in the way', () => {
    const door = floor.doors.find((candidate) => candidate.rooms.includes(room.id));
    if (door === undefined) throw new Error('no door');
    const { center, width, depth } = door.box;
    const shut = new Prop({ position: center, heading: 0 }, 'door', { width, depth }, false);
    const placed = roomPlaces(
      new Rng(9),
      room,
      [HEAVY],
      player,
      { arena, props: [...props, shut], vehicles: [] },
      slots,
    );
    const spot = placed[0]?.position;
    expect(spot).toBeDefined();
    if (spot !== undefined) {
      const nearest = closestPointOnHull({ width, length: depth }, shut.transform, spot);
      expect(nearest.distanceTo(spot)).toBeGreaterThan(1);
    }
  });
});
