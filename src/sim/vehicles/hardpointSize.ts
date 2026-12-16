import type { WeaponDef } from '../combat/WeaponDef';
import type { HardpointDef, HardpointSize } from './VehicleDef';

/** Smallest first. */
const ORDER: readonly HardpointSize[] = ['small', 'medium', 'large'];

/** Whether `weapon` fits `hardpoint` (P36): anything up to its size, so a big mount also takes a small gun. */
export function fitsHardpoint(
  weapon: Pick<WeaponDef, 'size'>,
  hardpoint: Pick<HardpointDef, 'size'>,
): boolean {
  return ORDER.indexOf(weapon.size) <= ORDER.indexOf(hardpoint.size);
}
