import type { KillCount, RunStatsSummary } from './RunStats';

/** One weapon over every match. */
export interface WeaponTotals {
  readonly fired: number;
  readonly landed: number;
  readonly damage: number;
  readonly kills: number;
}

/** One deployable over every match. */
export interface UtilityTotals {
  readonly used: number;
  readonly damage: number;
  readonly kills: number;
}

type ByName<T> = Readonly<Record<string, T>>;

/**
 * Everything counted across matches on this browser (player stats plan).
 * Vehicles and weapons are by `name`. Every leaf is a number, so matches add
 * up leaf by leaf (`addTotals`).
 */
export interface PlayerStats {
  readonly seconds: number;
  readonly played: number;
  readonly won: number;
  readonly lost: number;
  readonly kills: number;
  readonly runOver: number;
  readonly deaths: number;
  /** Of `deaths`, those by your own weapons. */
  readonly selfInflicted: number;
  readonly dealt: number;
  readonly taken: number;
  readonly friendlyDamage: number;
  /** Enemies destroyed, by kind. */
  readonly enemies: ByName<number>;
  /** Teammates destroyed by you, by kind. */
  readonly allies: ByName<number>;
  /** Seconds in each vehicle. */
  readonly vehicles: ByName<number>;
  readonly weapons: ByName<WeaponTotals>;
  readonly utilities: ByName<UtilityTotals>;
}

export const NO_STATS: PlayerStats = {
  seconds: 0,
  played: 0,
  won: 0,
  lost: 0,
  kills: 0,
  runOver: 0,
  deaths: 0,
  selfInflicted: 0,
  dealt: 0,
  taken: 0,
  friendlyDamage: 0,
  enemies: {},
  allies: {},
  vehicles: {},
  weapons: {},
  utilities: {},
};

const NO_WEAPON: WeaponTotals = { fired: 0, landed: 0, damage: 0, kills: 0 };
const NO_UTILITY: UtilityTotals = { used: 0, damage: 0, kills: 0 };

/** Where the app keeps them (localStorage). */
export const STATS_KEY = 'hardpoint.stats';
/** The playground's matches, kept apart: they show on the stats page but don't count for challenges. */
export const PLAYGROUND_STATS_KEY = 'hardpoint.stats.playground';

/** What a match's summary doesn't say. */
export interface MatchFacts {
  /** The vehicle driven (`VehicleDef.name`). */
  readonly vehicle: string;
  /** How it ended; undefined while it runs, or if it was left. */
  readonly outcome: 'victory' | 'defeat' | undefined;
  /** The sandbox, or the playtest panel or invincibility was used: only the time counts (L2). */
  readonly timeOnly: boolean;
}

/** One match so far, as totals. */
export function matchTotals(run: RunStatsSummary, facts: MatchFacts): PlayerStats {
  const { seconds } = run;
  if (seconds <= 0) {
    return NO_STATS; // built, never started
  }
  const time = { ...NO_STATS, seconds, vehicles: { [facts.vehicle]: seconds } };
  if (facts.timeOnly) {
    return time;
  }
  return {
    ...time,
    played: 1,
    won: facts.outcome === 'victory' ? 1 : 0,
    lost: facts.outcome === 'defeat' ? 1 : 0,
    kills: run.kills,
    runOver: run.runOver,
    deaths: run.deaths,
    selfInflicted: run.selfInflicted,
    dealt: run.damageDealt,
    taken: run.damageTaken,
    friendlyDamage: run.friendlyDamage,
    enemies: byVehicle(run.killsByVehicle),
    allies: byVehicle(run.friendlyKills),
    weapons: Object.fromEntries(
      run.weapons
        .filter(({ fired, landed, kills }) => fired + landed + kills > 0)
        .map(({ weapon, fired, landed, damage, kills }) => [
          weapon,
          { fired, landed, damage, kills },
        ]),
    ),
    utilities: Object.fromEntries(
      run.deployables
        .filter(({ used, damage }) => used + damage > 0)
        .map(({ weapon, used, damage, kills }) => [weapon, { used, damage, kills }]),
    ),
  };
}

function byVehicle(kills: readonly KillCount[]): Record<string, number> {
  return Object.fromEntries(kills.map(({ vehicle, count }) => [vehicle, count]));
}

/** `saved` with `change` added (`sign` −1: taken away). */
export function addTotals(saved: PlayerStats, change: PlayerStats, sign: 1 | -1 = 1): PlayerStats {
  const byName = (a: ByName<number>, b: ByName<number>): Record<string, number> =>
    merge(a, b, 0, (x, y) => x + sign * y);
  const plus = (key: NumberKey): number => saved[key] + sign * change[key];
  return {
    seconds: plus('seconds'),
    played: plus('played'),
    won: plus('won'),
    lost: plus('lost'),
    kills: plus('kills'),
    runOver: plus('runOver'),
    deaths: plus('deaths'),
    selfInflicted: plus('selfInflicted'),
    dealt: plus('dealt'),
    taken: plus('taken'),
    friendlyDamage: plus('friendlyDamage'),
    enemies: byName(saved.enemies, change.enemies),
    allies: byName(saved.allies, change.allies),
    vehicles: byName(saved.vehicles, change.vehicles),
    weapons: merge(saved.weapons, change.weapons, NO_WEAPON, (a, b) => ({
      fired: a.fired + sign * b.fired,
      landed: a.landed + sign * b.landed,
      damage: a.damage + sign * b.damage,
      kills: a.kills + sign * b.kills,
    })),
    utilities: merge(saved.utilities, change.utilities, NO_UTILITY, (a, b) => ({
      used: a.used + sign * b.used,
      damage: a.damage + sign * b.damage,
      kills: a.kills + sign * b.kills,
    })),
  };
}

type NumberKey = {
  [K in keyof PlayerStats]: PlayerStats[K] extends number ? K : never;
}[keyof PlayerStats];

function merge<T>(a: ByName<T>, b: ByName<T>, none: T, add: (x: T, y: T) => T): Record<string, T> {
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  return Object.fromEntries(
    [...names].map((name) => [name, add(a[name] ?? none, b[name] ?? none)]),
  );
}

export function serializeStats(stats: PlayerStats): string {
  return JSON.stringify(stats);
}

/** What was saved, read back: anything missing or unreadable counts as none, the rest is kept. */
export function parseStats(text: string | null): PlayerStats {
  let data: unknown;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    return NO_STATS;
  }
  const saved = record(data);
  const numbers = <T extends object>(from: unknown, none: T): T => {
    const values = record(from);
    return Object.fromEntries(Object.keys(none).map((key) => [key, amount(values[key])])) as T;
  };
  const named = <T>(from: unknown, read: (value: unknown) => T): Record<string, T> =>
    Object.fromEntries(Object.entries(record(from)).map(([name, value]) => [name, read(value)]));
  return {
    ...numbers(saved, NO_STATS), // the totals; the kinds by name follow
    enemies: named(saved.enemies, amount),
    allies: named(saved.allies, amount),
    vehicles: named(saved.vehicles, amount),
    weapons: named(saved.weapons, (value) => numbers(value, NO_WEAPON)),
    utilities: named(saved.utilities, (value) => numbers(value, NO_UTILITY)),
  };
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}
