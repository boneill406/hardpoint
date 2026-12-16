import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../src/sim/arena/generateFloor';
import { PathFollower } from '../../src/sim/ai/PathFollower';
import { Rng } from '../../src/sim/core/Rng';
import { Simulation } from '../../src/sim/core/Simulation';
import { INSURGENT_AI, NAV_GRID } from '../../src/sim/defs/ai';
import { ROOM_FLOOR, ROOM_RUN } from '../../src/sim/defs/rooms';
import { TICK_SECONDS } from '../../src/sim/core/time';
import { RoomClearMode } from '../../src/sim/modes/RoomClearMode';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../src/sim/vehicles/VehicleCommand';
import { createPilot } from './pilots';

// Whole generated floors, played room by room by a pilot who can't be
// destroyed: every floor must be winnable, with nobody leaving the map or the
// room being fought over. `ROOM_SEEDS=40 npx vitest run tests/soak/rooms.test.ts`

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const SEEDS = Array.from({ length: Number(env.ROOM_SEEDS ?? 2) }, (_, i) => i + 1);
const MAX_TICKS = 20 * 60 * 60;

describe('soak: whole floors of rooms', () => {
  it.each(SEEDS)(
    'seed %i: every room can be reached and cleared',
    async (seed) => {
      const floor = generateFloor(new Rng(seed), ROOM_FLOOR, NAV_GRID);
      const tough = { ...ROOM_RUN.player, health: 1e9 };
      const mode = new RoomClearMode({ ...ROOM_RUN, player: tough }, floor, { playerId: 1 });
      const physics = await RapierPhysicsWorld.create();
      const sim = new Simulation({ seed, physics, arena: floor.arena, mode });
      const pilot = createPilot('hunter', seed);
      const explore = createExplorer();
      const problems: string[] = [];
      let tick = 0;
      try {
        for (; tick < MAX_TICKS && mode.outcome === undefined; tick++) {
          const player = sim.world.ofType(Vehicle).find((v) => v.faction === 'player');
          if (player === undefined) {
            break;
          }
          const exploring = mode.status.phase === 'exploring';
          const command = exploring
            ? explore(sim, mode, player)
            : pilot.decide(tick, player, sim.queries);
          sim.tick(new Map([[1, command]]));
          if (!exploring) {
            const room = floor.rooms[mode.status.room];
            for (const vehicle of sim.world.ofType(Vehicle)) {
              const { x, z } = vehicle.transform.position.sub(
                room?.center ?? player.transform.position,
              );
              if (
                Math.abs(x) > ROOM_FLOOR.room.width / 2 ||
                Math.abs(z) > ROOM_FLOOR.room.depth / 2
              ) {
                problems.push(`tick ${tick}: ${vehicle.def.name} left room ${mode.status.room}`);
              }
            }
          }
          sim.events.flush();
        }
      } finally {
        sim.dispose();
      }
      expect(problems.slice(0, 5)).toEqual([]);
      expect(mode.status).toMatchObject({ phase: 'victory', cleared: mode.status.fights });
      if (env.ROOM_SEEDS !== undefined) {
        console.log(`seed ${seed}: ${(tick / 3600).toFixed(1)} min`);
      }
    },
    120_000,
  );
});

/**
 * Drives to an uncleared room that has a way in, the way an enemy tank drives:
 * steering alone would hang on a crate's corner for good (seed 51 did).
 */
function createExplorer(): (
  sim: Simulation,
  mode: RoomClearMode,
  player: Vehicle,
) => VehicleCommand {
  const follower = new PathFollower(INSURGENT_AI.driving, TICK_SECONDS);
  let goal = -1;
  let planned = -Infinity;
  return (sim, mode, player) => {
    const { position } = player.transform;
    const { clearedRooms } = mode.status;
    const next = mode.floor.rooms.find(
      (room) =>
        !clearedRooms.includes(room.id) &&
        mode.floor.doors.some(
          (door) =>
            door.rooms.includes(room.id) && door.rooms.some((id) => clearedRooms.includes(id)),
        ),
    );
    if (next === undefined) {
      return IDLE_COMMAND;
    }
    if (next.id !== goal || sim.tickCount - planned >= 30) {
      const path = sim.queries.findPath(position, next.center, player.id);
      follower.setPath(path ?? [], position, next.id === goal);
      goal = next.id;
      planned = sim.tickCount;
    }
    const { throttle, turn, toward } = follower.update(player.transform);
    return { ...IDLE_COMMAND, throttle, turn, aimPoint: toward };
  };
}
