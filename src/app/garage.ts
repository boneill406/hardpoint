import { WEAPONS } from '../sim/defs/weapons';
import type { WeaponChoice } from './weaponChoice';

/** localStorage: what you last fitted, kept between visits. */
export const GARAGE_KEY = 'hardpoint.garage';

/** What this browser keeps of the garage. */
export interface Garage {
  /** The vehicle last driven (id in `PLAYER_VEHICLES`); the starting one when left out. */
  readonly vehicle?: string;
  /** The weapons fitted, by vehicle. */
  readonly loadouts: Readonly<Record<string, WeaponChoice>>;
}

export const NEW_GARAGE: Garage = { loadouts: {} };

/** The garage with `vehicle` out in front, fitted with `weapons`. */
export function withLoadout(garage: Garage, vehicle: string, weapons: WeaponChoice): Garage {
  return { vehicle, loadouts: { ...garage.loadouts, [vehicle]: { ...weapons } } };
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
    const { vehicle, loadouts } = data as { vehicle?: unknown; loadouts?: unknown };
    if (typeof loadouts !== 'object' || loadouts === null) {
      return NEW_GARAGE;
    }
    return {
      ...(typeof vehicle === 'string' ? { vehicle } : {}),
      loadouts: Object.fromEntries(
        Object.entries(loadouts).map(([vehicle, weapons]) => [vehicle, weaponsOf(weapons)]),
      ),
    };
  } catch {
    return NEW_GARAGE;
  }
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
