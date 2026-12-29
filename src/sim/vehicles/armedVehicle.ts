import { WEAPONS } from '../defs/weapons';
import { fitsHardpoint, withstandsRecoil } from './hardpointSize';
import type { Livery, VehicleDef } from './VehicleDef';

/**
 * `vehicle` with `weapons` (ids in `WEAPONS`, by hardpoint) in place of the
 * guns it comes with. One it can't carry is left out and its own gun stays, so
 * a choice from another machine, or an old save, always gives a vehicle that works.
 * `livery`: the paint and decal it wears.
 */
export function armedVehicle(
  vehicle: VehicleDef,
  weapons: Readonly<Record<string, string>>,
  livery?: Livery,
): VehicleDef {
  const loadout = { ...vehicle.loadout };
  for (const hardpoint of vehicle.hardpoints) {
    const weapon = WEAPONS[weapons[hardpoint.id] ?? ''];
    if (
      weapon !== undefined &&
      fitsHardpoint(weapon, hardpoint) &&
      withstandsRecoil(weapon, vehicle)
    ) {
      loadout[hardpoint.id] = weapon;
    }
  }
  return { ...vehicle, loadout, ...(livery === undefined ? {} : { livery }) };
}
