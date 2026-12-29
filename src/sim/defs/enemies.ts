import type { EnemyDef, SoldierDef } from '../modes/WaveDef';
import {
  FLAME_AI,
  GUNNER_AI,
  HEAVY_AI,
  INSURGENT_AI,
  RIFLE_AI,
  ROCKET_AI,
  SCOUT_AI,
  SERGEANT_AI,
} from './ai';
import { FLAME_SOLDIER, MACHINE_GUNNER, RIFLEMAN, ROCKET_SOLDIER, SERGEANT } from './infantry';
import { ALLY_TANK, HEAVY_TANK, INSURGENT_TANK, SCOUT } from './vehicles';

// The insurgents' roster (M7-2b): a vehicle and the AI that drives it. Waves
// (`waves.ts`) list which of these each spawn group brings.
//
// The threats (P63) are fitted to 200 fights in generated rooms, played 60
// times each by the soak pilot. Measure again (`FIGHT_TRIES=60 npx vitest run
// tests/soak/fightScore.test.ts`) after changing a vehicle, its gun or its AI,
// or the player's.

/** The standard enemy: aim, use cover. */
export const LIGHT: EnemyDef = {
  vehicle: INSURGENT_TANK,
  ai: INSURGENT_AI,
  threat: { secondsToBeat: 3, damagePerSecond: 2.2 },
};

/**
 * Between the light and the heavy: only a boost brings one, on your side. Its
 * threat is a guess between theirs, not fitted; it counts only toward what
 * allies are drawn at the next checkpoint.
 */
export const MEDIUM: EnemyDef = {
  vehicle: ALLY_TANK,
  ai: INSURGENT_AI,
  threat: { secondsToBeat: 5, damagePerSecond: 4 },
};

/** Slow, tough in front, hits hard: flank it, or lure it over mines. */
export const HEAVY: EnemyDef = {
  vehicle: HEAVY_TANK,
  ai: HEAVY_AI,
  threat: { secondsToBeat: 8, damagePerSecond: 6.2 },
};

/**
 * Fast and fragile: circles you, so keep moving and watch your back. Its threat
 * is set above the fit (0.2 s, 1.7/s): the pilot never misses a circling scout,
 * so it made a swarm of them score nothing (T-173).
 */
export const SCOUT_CAR: EnemyDef = {
  vehicle: SCOUT,
  ai: SCOUT_AI,
  threat: { secondsToBeat: 1.5, damagePerSecond: 1 },
};

// Squads on foot (infantry plan). The soak pilot aims too well for them: it
// shot whole squads down unhurt. So their threats are fitted to a pilot whose
// aim is late and unsteady (`shaky`), against what tanks cost that same pilot
// (T-186). Each squad comes out near one light tank. Damage per second refit
// 2026-12-18 after squads began fighting from where they meet you and firing
// on the run (P2a–P2c): each cost about twice its old score. Again after
// each got a sergeant (P3): 1.05–1.4 times more (`FIGHT_TRIES=30`).

const RIFLE: SoldierDef = { vehicle: RIFLEMAN, ai: RIFLE_AI };
/** One who goes round while the base team shoots. */
const FLANKER: SoldierDef = { ...RIFLE, team: 'flank' };
/**
 * Every squad has one (P3, Brendan): he leads the rifles, and in the others
 * takes a rifleman's place. Grenades for a tank that sits still or hides.
 */
const SERGEANT_MAN: SoldierDef = { vehicle: SERGEANT, ai: SERGEANT_AI };

/** Five rifles, one of them the sergeant: harmless one by one, a nuisance together. */
export const RIFLE_SQUAD: EnemyDef = {
  ...SERGEANT_MAN,
  threat: { secondsToBeat: 4.9, damagePerSecond: 3.1 },
  followers: [RIFLE, RIFLE, FLANKER, FLANKER],
};

/** One rocket every few seconds: find its owner first. */
export const ROCKET_TEAM: EnemyDef = {
  vehicle: ROCKET_SOLDIER,
  ai: ROCKET_AI,
  threat: { secondsToBeat: 3.5, damagePerSecond: 3 },
  followers: [{ ...SERGEANT_MAN, team: 'flank' }, FLANKER],
};

/** Steady fire that pins you while two riflemen come round. */
export const GUN_SQUAD: EnemyDef = {
  vehicle: MACHINE_GUNNER,
  ai: GUNNER_AI,
  threat: { secondsToBeat: 4.7, damagePerSecond: 4.9 },
  followers: [SERGEANT_MAN, FLANKER, FLANKER],
};

/** Three rifles keep you busy while the flamer sneaks up: shoot him first, and his fuel goes up. */
export const FLAME_SQUAD: EnemyDef = {
  vehicle: FLAME_SOLDIER,
  ai: FLAME_AI,
  team: 'flank',
  threat: { secondsToBeat: 3.5, damagePerSecond: 3 },
  followers: [SERGEANT_MAN, RIFLE, RIFLE],
};
