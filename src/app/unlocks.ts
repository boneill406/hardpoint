import { STAR_RULES, STARTING_WEAPONS, WEAPON_COSTS, type StarRules } from '../sim/defs/unlocks';

/** One machine's progress between runs (campaign plan D8): stars to spend, weapons bought with them. */
export interface Unlocks {
  readonly stars: number;
  /** Bought weapons, ids in `WEAPONS`, in the order bought. */
  readonly bought: readonly string[];
}

export const NO_UNLOCKS: Unlocks = { stars: 0, bought: [] };

/** Where the app keeps them (localStorage). */
export const UNLOCKS_KEY = 'hardpoint.unlocks';

/** A run as stars count it. */
export interface RunForStars {
  /** Campaign rooms taken; 0 in a wave run. */
  readonly rooms: number;
  /** Waves cleared in a wave run; 0 in the campaign (its rooms already count them). */
  readonly waves: number;
  readonly kills: number;
  readonly won: boolean;
}

/** The stars a run earns. */
export function starsFor(run: RunForStars, rules: StarRules = STAR_RULES): number {
  return (
    run.rooms * rules.perRoom +
    Math.floor(run.waves / rules.wavesPerStar) +
    Math.floor(run.kills / rules.killsPerStar) +
    (run.won ? rules.victory : 0)
  );
}

/** Every weapon this machine may take: the starting ones and those bought. */
export function unlockedWeapons(unlocks: Unlocks): string[] {
  return [...STARTING_WEAPONS, ...unlocks.bought.filter((id) => !STARTING_WEAPONS.includes(id))];
}

/** Whether anything beyond the start has been bought, so a choice of weapons is worth showing. */
export function hasUnlocked(unlocks: Unlocks): boolean {
  return unlocks.bought.length > 0;
}

/** The unlocks after buying `weapon`; undefined if it isn't for sale, is owned, or costs more than the stars. */
export function buy(unlocks: Unlocks, weapon: string): Unlocks | undefined {
  const cost = WEAPON_COSTS[weapon];
  if (cost === undefined || unlocks.bought.includes(weapon) || cost > unlocks.stars) {
    return undefined;
  }
  return { stars: unlocks.stars - cost, bought: [...unlocks.bought, weapon] };
}

/** The unlocks after a run's stars. */
export function earn(unlocks: Unlocks, stars: number): Unlocks {
  return { ...unlocks, stars: unlocks.stars + Math.max(0, stars) };
}

/** What was saved, read back; anything unreadable is a fresh start, weapons no longer for sale dropped. */
export function parseUnlocks(text: string | null): Unlocks {
  if (text === null) {
    return NO_UNLOCKS;
  }
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== 'object' || data === null) {
      return NO_UNLOCKS;
    }
    const { stars, bought } = data as { stars?: unknown; bought?: unknown };
    const count = typeof stars === 'number' && Number.isFinite(stars) ? Math.max(0, stars) : 0;
    const ids = Array.isArray(bought)
      ? bought.filter((id): id is string => typeof id === 'string' && id in WEAPON_COSTS)
      : [];
    return { stars: Math.floor(count), bought: [...new Set(ids)] };
  } catch {
    return NO_UNLOCKS;
  }
}

export function serializeUnlocks(unlocks: Unlocks): string {
  return JSON.stringify(unlocks);
}
