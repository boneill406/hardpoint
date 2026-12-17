import type { SimQueries } from '../core/SimQueries';
import { inLane } from '../vehicles/lane';
import type { VehicleCommand } from '../vehicles/VehicleCommand';
import type { VehicleView } from '../vehicles/VehicleView';

/** Room (u) a driver leaves in front of a man of his own side, and how far ahead he looks (s of driving). */
const ROOM = 0.7;
const LOOK_AHEAD = 0.6;

/**
 * An AI tank's command, braked if it would run over a soldier of its own side
 * that its crew can see. One behind a corner is out of luck. Soldiers step out
 * of a friendly tank's way, and its routes go around them (`findPath`), so it
 * isn't held for long.
 */
export function mindSoldiers(
  command: VehicleCommand,
  self: VehicleView,
  world: SimQueries,
): VehicleCommand {
  if (command.throttle === 0) {
    return command;
  }
  const back = command.throttle < 0 ? Math.PI : 0;
  const distance = ROOM + self.linearVelocity.length() * LOOK_AHEAD;
  const inTheWay = world.vehicles().some(
    (man) =>
      man.def.infantry !== undefined &&
      man.faction === self.faction &&
      inLane(self, man, self.transform.heading + back, distance) !== undefined &&
      world.lineOfSight(self.transform.position, man.transform.position, {
        viewer: self.id,
        target: man.id,
      }),
  );
  return inTheWay ? { ...command, throttle: 0 } : command;
}
