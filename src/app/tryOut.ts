import { DEBUG_PARAM_SPECS } from './debugParams';
import { currentDevValues, devQuery } from './devQuery';

/** sessionStorage: the weapon being tried in the sandbox, and the page to go back to (Garage → Try it). */
export const TRYING_KEY = 'hardpoint.trying';
/** sessionStorage: the weapon whose Garage page to open on, back from trying it. */
export const GARAGE_PAGE_KEY = 'hardpoint.garagePage';

/** A weapon out on trial, and the query of the page it was tried from. */
export interface TryOut {
  readonly weapon: string;
  readonly from: string;
}

/** The sandbox a weapon is tried in: still targets of every kind, nobody shooting back. */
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
    const { weapon, from } = data as { weapon?: unknown; from?: unknown };
    return typeof weapon === 'string' && typeof from === 'string' ? { weapon, from } : undefined;
  } catch {
    return undefined;
  }
}
