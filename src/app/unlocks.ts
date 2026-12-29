import { BOOST_CAP, boostById, BOOSTS } from '../sim/defs/boosts';
import { decalById, paintById, type LiveryItem } from '../sim/defs/liveries';
import { playerVehicleById } from '../sim/defs/playerVehicles';
import { STAR_RULES, STARTING_WEAPONS, WEAPON_COSTS, type StarRules } from '../sim/defs/unlocks';
import type { Livery } from '../sim/vehicles/VehicleDef';

/** One machine's progress between runs (campaign plan D8): stars to spend, weapons bought with them. */
export interface Unlocks {
  readonly stars: number;
  /** Bought weapons, ids in `WEAPONS`, in the order bought. */
  readonly bought: readonly string[];
  /** Boosts held, by id in `BOOSTS`, each 1..`BOOST_CAP` (boosts plan B2); none when left out. */
  readonly boosts?: Readonly<Record<string, number>>;
  /** Vehicles bought, ids in `PLAYER_VEHICLES`; none when left out (everyone has the tank). */
  readonly vehicles?: readonly string[];
  /** Paints and decals bought, ids in `defs/liveries`; none when left out (everyone has the plain ones). */
  readonly liveries?: readonly string[];
  /** Challenges already paid, ids in `CHALLENGES`. */
  readonly challenges?: readonly string[];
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

/** Whether `vehicle` may be driven: the one everyone starts with, or one bought. */
export function ownsVehicle(unlocks: Unlocks, vehicle: string): boolean {
  return playerVehicleById(vehicle)?.price === 0 || (unlocks.vehicles ?? []).includes(vehicle);
}

/** The unlocks after buying `vehicle`; undefined if it isn't for sale, is owned, or costs more than the stars. */
export function buyVehicle(unlocks: Unlocks, vehicle: string): Unlocks | undefined {
  const price = playerVehicleById(vehicle)?.price;
  if (price === undefined || ownsVehicle(unlocks, vehicle) || price > unlocks.stars) {
    return undefined;
  }
  return {
    ...unlocks,
    stars: unlocks.stars - price,
    vehicles: [...(unlocks.vehicles ?? []), vehicle],
  };
}

/** Whether the paint or decal `id` may be worn: a free one, or one bought. */
export function ownsLivery(unlocks: Unlocks, id: string): boolean {
  return liveryItem(id)?.price === 0 || (unlocks.liveries ?? []).includes(id);
}

/** `livery` with only what may be worn (`everything`: the playground, where all of it may). */
export function ownedLivery(livery: Livery, unlocks: Unlocks, everything = false): Livery {
  const { paint, decal } = livery;
  const mine = (id: string): boolean => everything || ownsLivery(unlocks, id);
  return {
    ...(paint !== undefined && mine(paint) ? { paint } : {}),
    ...(decal !== undefined && mine(decal) ? { decal } : {}),
  };
}

/** The unlocks after buying the paint or decal `id`; undefined if it isn't for sale, is owned, or costs more than the stars. */
export function buyLivery(unlocks: Unlocks, id: string): Unlocks | undefined {
  const price = liveryItem(id)?.price;
  if (price === undefined || ownsLivery(unlocks, id) || price > unlocks.stars) {
    return undefined;
  }
  return {
    ...unlocks,
    stars: unlocks.stars - price,
    liveries: [...(unlocks.liveries ?? []), id],
  };
}

/** The unlocks after buying `weapon`; undefined if it isn't for sale, is owned, or costs more than the stars. */
export function buy(unlocks: Unlocks, weapon: string): Unlocks | undefined {
  const cost = WEAPON_COSTS[weapon];
  if (cost === undefined || unlocks.bought.includes(weapon) || cost > unlocks.stars) {
    return undefined;
  }
  return { ...unlocks, stars: unlocks.stars - cost, bought: [...unlocks.bought, weapon] };
}

/** How many of `boost` this machine holds. */
export function boostCount(unlocks: Unlocks, boost: string): number {
  return unlocks.boosts?.[boost] ?? 0;
}

/** The boosts held, in the order they are sold. */
export function heldBoosts(unlocks: Unlocks): string[] {
  return BOOSTS.map((boost) => boost.id).filter((id) => boostCount(unlocks, id) > 0);
}

/** The unlocks after buying one `boost`; undefined if it isn't sold, `BOOST_CAP` are held, or it costs more than the stars. */
export function buyBoost(unlocks: Unlocks, boost: string): Unlocks | undefined {
  const def = boostById(boost);
  const held = boostCount(unlocks, boost);
  if (def === undefined || held >= BOOST_CAP || def.price > unlocks.stars) {
    return undefined;
  }
  return {
    ...unlocks,
    stars: unlocks.stars - def.price,
    boosts: { ...unlocks.boosts, [boost]: held + 1 },
  };
}

/** The unlocks after a run started with `boost` (B4); unchanged if none is held. */
export function spendBoost(unlocks: Unlocks, boost: string): Unlocks {
  const held = boostCount(unlocks, boost);
  if (held <= 0) {
    return unlocks;
  }
  const boosts: Record<string, number> = { ...unlocks.boosts, [boost]: held - 1 };
  if (held === 1) {
    delete boosts[boost];
  }
  return { ...unlocks, boosts };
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
    const { stars, bought, boosts, vehicles, liveries, challenges } = data as {
      stars?: unknown;
      bought?: unknown;
      boosts?: unknown;
      vehicles?: unknown;
      liveries?: unknown;
      challenges?: unknown;
    };
    const count = typeof stars === 'number' && Number.isFinite(stars) ? Math.max(0, stars) : 0;
    const ids = Array.isArray(bought)
      ? bought.filter((id): id is string => typeof id === 'string' && id in WEAPON_COSTS)
      : [];
    const held = parseBoosts(boosts);
    const driven = Array.isArray(vehicles)
      ? vehicles.filter((id): id is string => typeof id === 'string' && forSale(id))
      : [];
    const worn = Array.isArray(liveries)
      ? liveries.filter(
          (id): id is string => typeof id === 'string' && (liveryItem(id)?.price ?? 0) > 0,
        )
      : [];
    const paid = Array.isArray(challenges)
      ? challenges.filter((id): id is string => typeof id === 'string')
      : [];
    return {
      stars: Math.floor(count),
      bought: [...new Set(ids)],
      ...(Object.keys(held).length === 0 ? {} : { boosts: held }),
      ...(driven.length === 0 ? {} : { vehicles: [...new Set(driven)] }),
      ...(worn.length === 0 ? {} : { liveries: [...new Set(worn)] }),
      ...(paid.length === 0 ? {} : { challenges: [...new Set(paid)] }),
    };
  } catch {
    return NO_UNLOCKS;
  }
}

function liveryItem(id: string): LiveryItem | undefined {
  return paintById(id) ?? decalById(id);
}

function forSale(vehicle: string): boolean {
  return (playerVehicleById(vehicle)?.price ?? 0) > 0;
}

/** Boosts as saved: only ones still sold, whole counts within 1..`BOOST_CAP`. */
function parseBoosts(data: unknown): Record<string, number> {
  const held: Record<string, number> = {};
  if (typeof data !== 'object' || data === null) {
    return held;
  }
  for (const [id, value] of Object.entries(data)) {
    if (boostById(id) !== undefined && typeof value === 'number' && Number.isFinite(value)) {
      const count = Math.min(BOOST_CAP, Math.floor(value));
      if (count > 0) {
        held[id] = count;
      }
    }
  }
  return held;
}

export function serializeUnlocks(unlocks: Unlocks): string {
  return JSON.stringify(unlocks);
}
