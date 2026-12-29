import { decalById, paintById } from '../sim/defs/liveries';
import { WEAPONS } from '../sim/defs/weapons';
import type { Livery } from '../sim/vehicles/VehicleDef';
import type { WeaponChoice } from './weaponChoice';

/** localStorage: what you last fitted, kept between visits. */
export const GARAGE_KEY = 'hardpoint.garage';

/** What this browser keeps of the garage. */
export interface Garage {
  /** The vehicle last driven (id in `PLAYER_VEHICLES`); the starting one when left out. */
  readonly vehicle?: string;
  /** The weapons fitted, by vehicle. */
  readonly loadouts: Readonly<Record<string, WeaponChoice>>;
  /** The paint and decal all your vehicles wear; the plain ones when left out. */
  readonly livery?: Livery;
}

export const NEW_GARAGE: Garage = { loadouts: {} };

/** The garage with `vehicle` out in front, fitted with `weapons`. */
export function withLoadout(garage: Garage, vehicle: string, weapons: WeaponChoice): Garage {
  return { ...garage, vehicle, loadouts: { ...garage.loadouts, [vehicle]: { ...weapons } } };
}

/** The garage with every vehicle wearing `livery`. */
export function withLivery(garage: Garage, livery: Livery): Garage {
  return { ...garage, livery };
}

export function serializeGarage(garage: Garage): string {
  return JSON.stringify(garage);
}

/** What was saved, read back; anything unreadable is left out. */
export function parseGarage(text: string | null): Garage {
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    if (typeof data !== 'object' || data === null) {
      return NEW_GARAGE;
    }
    const { vehicle, loadouts, livery } = data as Record<string, unknown>;
    const worn = liveryOf(livery);
    if (typeof loadouts !== 'object' || loadouts === null) {
      return NEW_GARAGE;
    }
    return {
      ...(typeof vehicle === 'string' ? { vehicle } : {}),
      loadouts: Object.fromEntries(
        Object.entries(loadouts).map(([vehicle, weapons]) => [vehicle, weaponsOf(weapons)]),
      ),
      ...(Object.keys(worn).length === 0 ? {} : { livery: worn }),
    };
  } catch {
    return NEW_GARAGE;
  }
}

function liveryOf(data: unknown): Livery {
  if (typeof data !== 'object' || data === null) {
    return {};
  }
  const { paint, decal } = data as Record<string, unknown>;
  return {
    ...(typeof paint === 'string' && paintById(paint) !== undefined ? { paint } : {}),
    ...(typeof decal === 'string' && decalById(decal) !== undefined ? { decal } : {}),
  };
}

function weaponsOf(data: unknown): WeaponChoice {
  if (typeof data !== 'object' || data === null) {
    return {};
  }
  const kept: WeaponChoice = {};
  for (const slot of ['primary', 'secondary', 'utility'] as const) {
    const id = (data as Record<string, unknown>)[slot];
    if (typeof id === 'string' && WEAPONS[id] !== undefined) {
      kept[slot] = id;
    }
  }
  return kept;
}
