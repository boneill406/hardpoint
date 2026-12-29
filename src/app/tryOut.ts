import { DEBUG_PARAM_SPECS } from './debugParams';
import { currentDevValues, devQuery } from './devQuery';
import { GARAGE_TABS, type GarageTab } from './GarageMenus';

/** sessionStorage: what is being tried in the sandbox, and the page to go back to (Garage → Try it). */
export const TRYING_KEY = 'hardpoint.trying';
/** sessionStorage: what was tried, whose page the garage opens on again. */
export const GARAGE_PAGE_KEY = 'hardpoint.garagePage';

/** A weapon or vehicle out on trial, and the query of the page it was tried from. */
export interface TryOut {
  readonly id: string;
  /** The garage tab it was on: the mount a weapon goes on, or `vehicle`. */
  readonly tab: GarageTab;
  /** What it is tried in (id in `PLAYER_VEHICLES`): itself, for a vehicle. */
  readonly vehicle: string;
  readonly from: string;
}

/** The sandbox it is tried in: still targets of every kind, nobody shooting back. */
export function tryQuery(search: string): string {
  const values = currentDevValues(search, DEBUG_PARAM_SPECS);
  return devQuery(
    {
      ...values,
      mode: 'sandbox',
      arsenal: 'on',
      dummies: 'on',
      enemies: '0',
      infantry: '0',
      chassis: 'tank',
    },
    DEBUG_PARAM_SPECS,
  );
}

/** What was saved under `TRYING_KEY`, read back; undefined for nothing, or nothing readable. */
export function parseTryOut(text: string | null): TryOut | undefined {
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    if (typeof data !== 'object' || data === null) {
      return undefined;
    }
    const { id, tab, vehicle, from } = data as Partial<Record<keyof TryOut, unknown>>;
    const known = GARAGE_TABS.find((candidate) => candidate === tab);
    return typeof id === 'string' &&
      typeof from === 'string' &&
      typeof vehicle === 'string' &&
      known !== undefined
      ? { id, tab: known, vehicle, from }
      : undefined;
  } catch {
    return undefined;
  }
}
