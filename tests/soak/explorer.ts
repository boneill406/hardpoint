import { PathFollower } from '../../src/sim/ai/PathFollower';
import type { Simulation } from '../../src/sim/core/Simulation';
import { INSURGENT_AI } from '../../src/sim/defs/ai';
import { TICK_SECONDS } from '../../src/sim/core/time';
import type { RoomClearMode } from '../../src/sim/modes/RoomClearMode';
import type { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../src/sim/vehicles/VehicleCommand';
/**
 * Drives to an uncleared room that has a way in, the way an enemy tank drives:
 * steering alone would hang on a crate's corner for good (seed 51 did).
 */
export function createExplorer(): (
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
