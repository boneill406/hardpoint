import type { EnemyDef } from '../modes/WaveDef';
import { HEAVY_AI, INSURGENT_AI, RIFLE_AI, SCOUT_AI } from './ai';
import { RIFLE_SQUAD } from './infantry';
import { HEAVY_TANK, INSURGENT_TANK, SCOUT } from './vehicles';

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

/**
 * Soldiers on foot (infantry plan, prototype: sandbox only). Its threat is a
 * guess until it is measured, so no fight may use it yet.
 */
export const RIFLES: EnemyDef = {
  vehicle: RIFLE_SQUAD,
  ai: RIFLE_AI,
  threat: { secondsToBeat: 2, damagePerSecond: 1.2 },
};
