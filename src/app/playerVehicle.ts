import type { WeaponDef } from '../sim/combat/WeaponDef';
import { HEAVY_TANK, INSURGENT_TANK, PLAYER_TANK, SCOUT, WALKER } from '../sim/defs/vehicles';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';

/** What the player can drive (`?chassis=`): the enemies' vehicles in the sandbox only (P31). */
export type ChassisName = 'tank' | 'light' | 'heavy' | 'scout' | 'walker';

const VEHICLES: Readonly<Record<ChassisName, VehicleDef>> = {
  tank: PLAYER_TANK,
  light: withoutWindups(INSURGENT_TANK),
  heavy: withoutWindups(HEAVY_TANK),
  scout: withoutWindups(SCOUT),
  walker: WALKER,
};

export const CHASSIS = Object.keys(VEHICLES) as readonly ChassisName[];

/** The vehicles that are the enemies', so only for trying out in the sandbox. */
export const ENEMY_CHASSIS: readonly ChassisName[] = ['light', 'heavy', 'scout'];

export function playerVehicle(chassis: ChassisName): VehicleDef {
  return VEHICLES[chassis];
}

/**
 * An enemy gun winds up to warn the player before it fires. With the player
 * on the trigger there is nobody to warn, and a click would seem to do nothing.
 */
function withoutWindups(def: VehicleDef): VehicleDef {
  const loadout = Object.entries(def.loadout).map(([hardpoint, weapon]): [string, WeaponDef] => [
    hardpoint,
    { ...weapon, limiters: weapon.limiters.filter((limiter) => limiter.kind !== 'windup') },
  ]);
  return { ...def, loadout: Object.fromEntries(loadout) };
}
