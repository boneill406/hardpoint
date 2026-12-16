import type { SimDebugAction } from '../sim/core/SimDebugAction';
import { WEAPONS } from '../sim/defs/weapons';
import type { WeaponDef } from '../sim/combat/WeaponDef';
import type { Vehicle } from '../sim/vehicles/Vehicle';
import { fitsHardpoint } from '../sim/vehicles/hardpointSize';
import type { HardpointSize, VehicleDef, WeaponSlot } from '../sim/vehicles/VehicleDef';

/** The player's picked weapon per trigger (weapon ids from `WEAPONS`), kept across restarts. */
export type WeaponChoice = Partial<Record<WeaponSlot, string>>;

/**
 * The debug refits that put weapon `weaponId` on every hardpoint of
 * `vehicle` fired by `slot` (walker spike weapon picker). Empty for an
 * unknown id, or a weapon that doesn't go in that slot (`slotsFor`) or is too big for its hardpoint (P36).
 */
export function refitsFor(vehicle: Vehicle, slot: WeaponSlot, weaponId: string): SimDebugAction[] {
  const weapon = WEAPONS[weaponId];
  if (weapon === undefined || !slotsFor(weapon).includes(slot)) {
    return [];
  }
  return vehicle.def.hardpoints
    .filter((hardpoint) => hardpoint.trigger === slot && fitsHardpoint(weapon, hardpoint))
    .map((hardpoint) => ({ kind: 'refit', vehicle: vehicle.id, hardpoint: hardpoint.id, weapon }));
}

/**
 * Which slots a weapon may be picked for (walker spike picker; Brendan):
 * deployables (the mine layer, the EMP and smoke launchers, the sentry, the barricade) only in utility, every
 * other weapon only in primary or secondary.
 */
export function slotsFor(weapon: WeaponDef): readonly WeaponSlot[] {
  const deployable =
    weapon.deploy !== undefined ||
    weapon.emp !== undefined ||
    weapon.smoke !== undefined ||
    weapon.sentry !== undefined ||
    weapon.barricade !== undefined;
  return deployable ? ['utility'] : ['primary', 'secondary'];
}

/** The slots of `vehicle` that can carry `weapon`: the right kind (`slotsFor`), on a hardpoint big enough (P36). */
export function slotsOn(
  vehicle: Pick<VehicleDef, 'hardpoints'>,
  weapon: WeaponDef,
): readonly WeaponSlot[] {
  return slotsFor(weapon).filter((slot) =>
    vehicle.hardpoints.some(
      (hardpoint) => hardpoint.trigger === slot && fitsHardpoint(weapon, hardpoint),
    ),
  );
}

/** The size of the hardpoint `slot` fires on `vehicle`, for the menus; undefined without one. */
export function slotSize(
  vehicle: Pick<VehicleDef, 'hardpoints'>,
  slot: WeaponSlot,
): HardpointSize | undefined {
  return vehicle.hardpoints.find((hardpoint) => hardpoint.trigger === slot)?.size;
}

/** Whether the weapon with this def name is a deployable (utility only): run stats count those apart (P4). */
export function isDeployableName(name: string): boolean {
  const def = Object.values(WEAPONS).find((weapon) => weapon.name === name);
  return def !== undefined && slotsFor(def).includes('utility');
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

/**
 * What the picker shows per slot: the player's pick, else what is fitted. Not
 * just what is fitted: after a restart the picks are queued as refits for the
 * new tank's first tick, so until then it still carries the default loadout (P24).
 */
export function shownWeapons(vehicle: Vehicle, choice: WeaponChoice): WeaponChoice {
  return {
    primary: choice.primary ?? fittedWeaponId(vehicle, 'primary'),
    secondary: choice.secondary ?? fittedWeaponId(vehicle, 'secondary'),
    utility: choice.utility ?? fittedWeaponId(vehicle, 'utility'),
  };
}

/**
 * The next weapon (`step` 1) or the one before (−1) that `vehicle` can carry in
 * `slot`, wrapping round (loadout screen, P26); undefined if it has no such slot.
 */
export function nextWeaponId(
  vehicle: Pick<VehicleDef, 'hardpoints'>,
  slot: WeaponSlot,
  current: string | undefined,
  step: 1 | -1,
): string | undefined {
  const ids = Object.keys(WEAPONS).filter((id) => {
    const def = WEAPONS[id];
    return def !== undefined && slotsOn(vehicle, def).includes(slot);
  });
  const at = current === undefined ? -1 : ids.indexOf(current);
  const next = at < 0 ? 0 : (at + step + ids.length) % ids.length;
  return ids[next];
}
