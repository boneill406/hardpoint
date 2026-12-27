import { PathFollower } from '../../src/sim/ai/PathFollower';
import type { Simulation } from '../../src/sim/core/Simulation';
import { INSURGENT_AI } from '../../src/sim/defs/ai';
import { TICK_SECONDS } from '../../src/sim/core/time';
import type { FloorDef } from '../../src/sim/arena/FloorDef';
import type { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../src/sim/vehicles/VehicleCommand';
/** A run on a floor of rooms (rooms mode, the campaign), as the explorer reads it. */
export interface FloorRun {
  readonly floor: FloorDef;
  /** The rooms cleared or held so far. */
  readonly clearedRooms: readonly number[];
}

/**
 * Drives to an uncleared room that has a way in, the way an enemy tank drives:
 * steering alone would hang on a crate's corner for good (seed 51 did).
 */
export function createExplorer(): (
  sim: Simulation,
  run: FloorRun,
  player: Vehicle,
) => VehicleCommand {
  const follower = new PathFollower(INSURGENT_AI.driving, TICK_SECONDS);
  let goal = -1;
  let planned = -Infinity;
  return (sim, { floor, clearedRooms }, player) => {
    const { position } = player.transform;
    const next = floor.rooms.find(
      (room) =>
        !clearedRooms.includes(room.id) &&
        floor.doors.some(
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
