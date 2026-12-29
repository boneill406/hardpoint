import type { RefitAction } from '../sim/core/SimDebugAction';
import { WEAPONS } from '../sim/defs/weapons';
import type { WeaponDef } from '../sim/combat/WeaponDef';
import type { Vehicle } from '../sim/vehicles/Vehicle';
import { armedVehicle } from '../sim/vehicles/armedVehicle';
import { fitsHardpoint, withstandsRecoil } from '../sim/vehicles/hardpointSize';
import type { VehicleDef, WeaponSlot } from '../sim/vehicles/VehicleDef';

/** The player's picked weapon per trigger (weapon ids from `WEAPONS`), kept across restarts. */
export type WeaponChoice = Partial<Record<WeaponSlot, string>>;

/**
 * The debug refits that put weapon `weaponId` on every hardpoint of
 * `vehicle` fired by `slot` (walker spike weapon picker). Empty for an
 * unknown id, or a weapon that slot can't carry (`slotsOn`).
 */
export function refitsFor(vehicle: Vehicle, slot: WeaponSlot, weaponId: string): RefitAction[] {
  const weapon = WEAPONS[weaponId];
  if (weapon === undefined || !slotsOn(vehicle.def, weapon).includes(slot)) {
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
  return isDeployable(weapon) ? ['utility'] : ['primary', 'secondary'];
}

/** Whether a weapon puts something down (or pops smoke, or an EMP) rather than being a gun. */
export function isDeployable(weapon: WeaponDef): boolean {
  return (
    weapon.deploy !== undefined ||
    weapon.emp !== undefined ||
    weapon.smoke !== undefined ||
    weapon.sentry !== undefined ||
    weapon.barricade !== undefined
  );
}

/** The slots of `vehicle` that can carry `weapon`: the right kind (`slotsFor`), a hardpoint big enough (P36), recoil it can take (P42). */
export function slotsOn(
  vehicle: Pick<VehicleDef, 'hardpoints' | 'maxRecoil'>,
  weapon: WeaponDef,
): readonly WeaponSlot[] {
  return slotsFor(weapon).filter(
    (slot) =>
      vehicle.hardpoints.some((hardpoint) => hardpoint.trigger === slot) &&
      whyNot(vehicle, slot, weapon) === undefined,
  );
}

/**
 * Why `vehicle` can't carry `weapon` in `slot`, for the picker to show (P42);
 * undefined if it can. Only for slots it has and weapons of the right kind.
 */
export function whyNot(
  vehicle: Pick<VehicleDef, 'hardpoints' | 'maxRecoil'>,
  slot: WeaponSlot,
  weapon: WeaponDef,
): 'too big' | 'too much recoil' | undefined {
  const mounts = vehicle.hardpoints.filter((hardpoint) => hardpoint.trigger === slot);
  if (!mounts.some((hardpoint) => fitsHardpoint(weapon, hardpoint))) {
    return 'too big';
  }
  return withstandsRecoil(weapon, vehicle) ? undefined : 'too much recoil';
}

/** The slots `weapon` is the right kind for but `vehicle` can't carry it in, and why (P42). */
export function blockedSlots(
  vehicle: Pick<VehicleDef, 'hardpoints' | 'maxRecoil'>,
  weapon: WeaponDef,
): Partial<Record<WeaponSlot, string>> {
  return Object.fromEntries(
    slotsFor(weapon)
      .filter((slot) => vehicle.hardpoints.some((hardpoint) => hardpoint.trigger === slot))
      .flatMap((slot) => {
        const reason = whyNot(vehicle, slot, weapon);
        return reason === undefined ? [] : [[slot, reason]];
      }),
  );
}

/** Whether the weapon with this def name is a deployable (utility only): run stats count those apart (P4). */
export function isDeployableName(name: string): boolean {
  const def = Object.values(WEAPONS).find((weapon) => weapon.name === name);
  return def !== undefined && isDeployable(def);
}

/** Every refit a choice needs on a fresh vehicle (a restart keeps the picked weapons). */
export function refitsForChoice(vehicle: Vehicle, choice: WeaponChoice): RefitAction[] {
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
 * What `vehicle` carries with `choice` fitted: each pick it can take, else the
 * weapon it comes with. From the def alone, so the garage needs no tank in the world.
 */
export function carriedBy(vehicle: VehicleDef, choice: WeaponChoice): WeaponChoice {
  const carried: WeaponChoice = {};
  for (const { id, trigger } of vehicle.hardpoints) {
    if (carried[trigger] !== undefined) {
      continue;
    }
    const picked = choice[trigger];
    const def = picked === undefined ? undefined : WEAPONS[picked];
    carried[trigger] =
      def !== undefined && slotsOn(vehicle, def).includes(trigger)
        ? picked
        : Object.keys(WEAPONS).find((weapon) => WEAPONS[weapon] === vehicle.loadout[id]);
  }
  return carried;
}

/** The picks `vehicle` can take, by hardpoint: what the sim is told it carries (`armedVehicle`). */
export function picksByHardpoint(
  vehicle: VehicleDef,
  choice: WeaponChoice,
): Readonly<Record<string, string>> {
  const carried = carriedBy(vehicle, choice);
  return Object.fromEntries(
    vehicle.hardpoints.flatMap(({ id, trigger }) => {
      const picked = choice[trigger];
      return picked === undefined || carried[trigger] !== picked ? [] : [[id, picked]];
    }),
  );
}

/** `vehicle` with `choice` fitted in place of the guns it comes with. */
export function fittedWith(vehicle: VehicleDef, choice: WeaponChoice): VehicleDef {
  return armedVehicle(vehicle, picksByHardpoint(vehicle, choice));
}

/** The triggers a kept loadout may name. */
const CHOICE_SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'utility'];

/**
 * A loadout kept as JSON (co-op: chosen in the lobby, before the page reloads
 * into the match), read back: only known triggers and weapons, and of those
 * only ones you may pick (`allowed`; every weapon when undefined, the
 * playground). Anything unreadable is no choice.
 */
export function keptLoadout(
  text: string | null,
  allowed: ReadonlySet<string> | undefined,
): WeaponChoice {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text ?? 'null');
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return {};
  }
  const kept: WeaponChoice = {};
  for (const slot of CHOICE_SLOTS) {
    const id = (parsed as Record<string, unknown>)[slot];
    if (typeof id === 'string' && WEAPONS[id] !== undefined && (allowed?.has(id) ?? true)) {
      kept[slot] = id;
    }
  }
  return kept;
}
