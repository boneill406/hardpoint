import type { WeaponDef } from '../sim/combat/WeaponDef';
import { HEAVY_TANK, INSURGENT_TANK, PLAYER_TANK, SCOUT, WALKER } from '../sim/defs/vehicles';
import { PLAYER_SOLDIER } from '../sim/defs/playerSoldier';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';

/** What the player can be (`?chassis=`): the enemies' vehicles (P31) and a soldier on foot in the sandbox only. */
export type ChassisName = 'tank' | 'light' | 'heavy' | 'scout' | 'walker' | 'soldier';

const VEHICLES: Readonly<Record<ChassisName, VehicleDef>> = {
  tank: PLAYER_TANK,
  light: withoutWindups(INSURGENT_TANK),
  heavy: withoutWindups(HEAVY_TANK),
  scout: withoutWindups(SCOUT),
  walker: WALKER,
  soldier: PLAYER_SOLDIER,
};

export const CHASSIS = Object.keys(VEHICLES) as readonly ChassisName[];

/** Only for trying out in the sandbox: the runs are balanced for a tank. */
export const SANDBOX_CHASSIS: readonly ChassisName[] = ['light', 'heavy', 'scout', 'soldier'];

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
