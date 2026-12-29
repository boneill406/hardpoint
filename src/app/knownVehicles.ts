import {
  FLAME_SOLDIER,
  MACHINE_GUNNER,
  RIFLEMAN,
  ROCKET_SOLDIER,
  SERGEANT,
} from '../sim/defs/infantry';
import { ALLY_TANK } from '../sim/defs/vehicles';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import { CHASSIS, playerVehicle } from './playerVehicle';

const KNOWN: ReadonlyMap<string, VehicleDef> = new Map(
  [
    ...CHASSIS.map(playerVehicle),
    ALLY_TANK,
    RIFLEMAN,
    SERGEANT,
    MACHINE_GUNNER,
    ROCKET_SOLDIER,
    FLAME_SOLDIER,
  ].map((def) => [def.name, def]),
);

/** The vehicle or soldier called `name`, for stats kept from other matches; undefined if the game has none now. */
export function vehicleNamed(name: string): VehicleDef | undefined {
  return KNOWN.get(name);
}

/** A vehicle's name on the menus. "Player tank" would read oddly to the player. */
export function vehicleLabel(def: VehicleDef): string {
  return def.look === 'medium' ? 'Medium tank' : def.name;
}
