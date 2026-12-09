import type { SimDebugAction } from '../sim/core/SimDebugAction';
import { WEAPONS } from '../sim/defs/weapons';
import type { Vehicle } from '../sim/vehicles/Vehicle';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';

/** The player's picked weapon per trigger (weapon ids from `WEAPONS`), kept across restarts. */
export type WeaponChoice = Partial<Record<WeaponSlot, string>>;

/**
 * The debug refits that put weapon `weaponId` on every hardpoint of
 * `vehicle` fired by `slot` (walker spike weapon picker). Empty for an
 * unknown id. No size check: any weapon may go on any hardpoint for now.
 */
export function refitsFor(vehicle: Vehicle, slot: WeaponSlot, weaponId: string): SimDebugAction[] {
  const weapon = WEAPONS[weaponId];
  if (weapon === undefined) {
    return [];
  }
  return vehicle.def.hardpoints
    .filter((hardpoint) => hardpoint.trigger === slot)
    .map((hardpoint) => ({ kind: 'refit', vehicle: vehicle.id, hardpoint: hardpoint.id, weapon }));
}

/** Every refit a choice needs on a fresh vehicle (a restart keeps the picked weapons). */
export function refitsForChoice(vehicle: Vehicle, choice: WeaponChoice): SimDebugAction[] {
  return (Object.entries(choice) as [WeaponSlot, string][]).flatMap(([slot, id]) =>
    refitsFor(vehicle, slot, id),
  );
}

/** The weapon id fitted on `slot` now (the first such hardpoint), for showing the current pick. */
export function fittedWeaponId(vehicle: Vehicle, slot: WeaponSlot): string | undefined {
  const mount = vehicle.mounts.find((candidate) => candidate.hardpoint.trigger === slot);
  if (mount === undefined) {
    return undefined;
  }
  return Object.keys(WEAPONS).find((id) => WEAPONS[id] === mount.weapon.def);
}
