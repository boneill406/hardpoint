import { PLAYER_VEHICLES } from '../sim/defs/playerVehicles';
import { MAX_VEHICLE_SPEED, type VehicleDef } from '../sim/vehicles/VehicleDef';
import type { Stat } from './weaponStats';

/** The most armor any of them has: what the bars are measured against. */
const MOST_ARMOR = Math.max(...PLAYER_VEHICLES.map(({ vehicle }) => vehicle.health));

const RECOIL_WORDS = { low: 'light', medium: 'medium', high: 'any' } as const;

/** A vehicle's numbers for its card. */
export function vehicleStats(def: VehicleDef): Stat[] {
  const { locomotion } = def;
  const speed = locomotion.kind === 'static' ? 0 : locomotion.topSpeed;
  return [
    { label: 'Armor', text: `${def.health}`, share: def.health / MOST_ARMOR },
    { label: 'Speed', text: `${speed} u/s`, share: speed / MAX_VEHICLE_SPEED },
    { label: 'Recoil it takes', text: RECOIL_WORDS[def.maxRecoil] },
  ];
}

/** How it handles and what it mounts, in a few words each. */
export function vehicleTraits(def: VehicleDef): string[] {
  const { front } = def.armor;
  const guns = def.hardpoints
    .filter(({ trigger }) => trigger !== 'utility')
    .map(({ size }) => size)
    .join(' and ');
  return [
    ...handling(def),
    ...(front < 0.6 ? ['Thick front armor'] : front >= 1 ? ['Thin all round'] : []),
    `Guns: ${guns}`,
  ];
}

function handling(def: VehicleDef): string[] {
  switch (def.locomotion.kind) {
    case 'tracked':
      return ['Turns on the spot'];
    case 'wheeled':
      return ['Turns only while rolling'];
    case 'legged':
      return ['Walks any way, whatever it faces'];
    default:
      return [];
  }
}
