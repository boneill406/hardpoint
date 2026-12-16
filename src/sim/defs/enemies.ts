import type { EnemyDef } from '../modes/WaveDef';
import { HEAVY_AI, INSURGENT_AI, SCOUT_AI } from './ai';
import { HEAVY_TANK, INSURGENT_TANK, SCOUT } from './vehicles';

// The insurgents' roster (M7-2b): a vehicle and the AI that drives it. Waves
// (`waves.ts`) list which of these each spawn group brings.

/** The standard enemy: aim, use cover. */
export const LIGHT: EnemyDef = { vehicle: INSURGENT_TANK, ai: INSURGENT_AI };

/** Slow, tough in front, hits hard: flank it, or lure it over mines. */
export const HEAVY: EnemyDef = { vehicle: HEAVY_TANK, ai: HEAVY_AI };

/** Fast and fragile: circles you, so keep moving and watch your back. */
export const SCOUT_CAR: EnemyDef = { vehicle: SCOUT, ai: SCOUT_AI };
