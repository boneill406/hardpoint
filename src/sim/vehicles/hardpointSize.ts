import type { WeaponDef } from '../combat/WeaponDef';
import type { HardpointDef, HardpointSize, RecoilLevel, VehicleDef } from './VehicleDef';

/** Smallest first. */
const ORDER: readonly HardpointSize[] = ['small', 'medium', 'large'];

/** Whether `weapon` fits `hardpoint` (P36): anything up to its size, so a big mount also takes a small gun. */
export function fitsHardpoint(
  weapon: Pick<WeaponDef, 'size'>,
  hardpoint: Pick<HardpointDef, 'size'>,
): boolean {
  return ORDER.indexOf(weapon.size) <= ORDER.indexOf(hardpoint.size);
}

/** Mildest first. */
const RECOIL: readonly RecoilLevel[] = ['low', 'medium', 'high'];

/** Whether `vehicle` can take `weapon`'s kick, whatever the hardpoint's size (P42). */
export function withstandsRecoil(
  weapon: Pick<WeaponDef, 'recoil'>,
  vehicle: Pick<VehicleDef, 'maxRecoil'>,
): boolean {
  return RECOIL.indexOf(weapon.recoil) <= RECOIL.indexOf(vehicle.maxRecoil);
}
