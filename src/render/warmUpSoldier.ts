import { Vec2 } from '../sim/core/Vec2';
import { RIFLEMAN } from '../sim/defs/infantry';
import { ScriptedController } from '../sim/debug/ScriptedController';
import { IDLE_COMMAND } from '../sim/vehicles/VehicleCommand';
import type { Vehicle } from '../sim/vehicles/Vehicle';
import { createVehicle } from '../sim/vehicles/VehicleFactory';

/** Clear of the ids `warmUpShots` gives out. */
const ID = 100;

/** A soldier in no simulation, for `Renderer.warmUp` to draw: a figure on a skeleton has shaders of its own. */
export function warmUpSoldier(): Vehicle {
  const soldier = createVehicle(RIFLEMAN, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'insurgent',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
  soldier.assignId(ID);
  return soldier;
}
