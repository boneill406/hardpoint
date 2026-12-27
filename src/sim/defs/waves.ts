import type { EndlessDef, WaveSurvivalDef } from '../modes/WaveDef';
import {
  FLAME_SQUAD,
  GUN_SQUAD,
  HEAVY,
  LIGHT,
  RIFLE_SQUAD,
  ROCKET_TEAM,
  SCOUT_CAR,
} from './enemies';
import { PLAYER_TANK } from './vehicles';

// GDD §2, M5 plan D2, M7-2b and the infantry plan: five waves, escalating by count, kind, timing
// (together or staggered) and clustering (one gate or spread). Lineups and
// gates are picked per run. Starting values for tuning in play.

export const SLICE_WAVES: WaveSurvivalDef = {
  player: PLAYER_TANK,
  timing: { banner: 2, warning: 1, cleared: 1.5, breather: 5 },
  // Slots 2.4 u apart: two 1.6 u-wide hulls with 0.8 u between them.
  // A gate is skipped while any tank is within 3 u of a spot (M5 plan D3).
  slots: { inset: 2.5, spacing: 2.4, clearance: 3, barricadeClearance: 2, playerDistance: 9 },
  waves: [
    {
      // Basics.
      lineups: [
        [{ at: 0, enemies: [LIGHT], from: 'one-gate' }],
        // Two scouts: learn to lead a target.
        [{ at: 0, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' }],
        // Five rifles: learn what your machine gun is for.
        [{ at: 0, enemies: [RIFLE_SQUAD], from: 'one-gate' }],
      ],
      repair: 0.2,
    },
    {
      // A second angle, with time to deal with the first.
      lineups: [
        [
          { at: 0, enemies: [LIGHT], from: 'one-gate' },
          { at: 4, enemies: [LIGHT], from: 'one-gate' },
        ],
        [
          { at: 0, enemies: [LIGHT], from: 'one-gate' },
          { at: 4, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
        ],
        // Men on foot first, then a tank to look up for.
        [
          { at: 0, enemies: [RIFLE_SQUAD], from: 'one-gate' },
          { at: 4, enemies: [LIGHT], from: 'one-gate' },
        ],
      ],
      repair: 0.2,
    },
    {
      lineups: [
        // A pair, then a flank.
        [
          { at: 0, enemies: [LIGHT, LIGHT], from: 'one-gate' },
          { at: 5, enemies: [LIGHT], from: 'one-gate' },
        ],
        // Scouts to turn you round, then a pair of tanks.
        [
          { at: 0, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
          { at: 5, enemies: [LIGHT, LIGHT], from: 'one-gate' },
        ],
        // The first heavy, alone to learn on, then company.
        [
          { at: 0, enemies: [HEAVY], from: 'one-gate' },
          { at: 8, enemies: [LIGHT], from: 'one-gate' },
        ],
        // A machine gun beside a tank, then rockets.
        [
          { at: 0, enemies: [LIGHT, GUN_SQUAD], from: 'one-gate' },
          { at: 6, enemies: [ROCKET_TEAM], from: 'one-gate' },
        ],
        // Rockets in cover while a pair of tanks keeps you busy.
        [
          { at: 0, enemies: [ROCKET_TEAM], from: 'one-gate' },
          { at: 5, enemies: [LIGHT, LIGHT], from: 'one-gate' },
        ],
      ],
      repair: 0.2,
    },
    {
      lineups: [
        // Surrounded, then one more.
        [
          { at: 0, enemies: [LIGHT, LIGHT, LIGHT], from: 'spread' },
          { at: 6, enemies: [LIGHT], from: 'one-gate' },
        ],
        // A heavy to hold you in place while scouts come round.
        [
          { at: 0, enemies: [HEAVY], from: 'one-gate' },
          { at: 4, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
        ],
        // A swarm of scouts, then a tank.
        [
          { at: 0, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
          { at: 3, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
          { at: 7, enemies: [LIGHT], from: 'one-gate' },
        ],
        // Two squads to settle in, a pair of tanks, then a flamer.
        [
          { at: 0, enemies: [RIFLE_SQUAD, ROCKET_TEAM], from: 'one-gate' },
          { at: 5, enemies: [LIGHT, LIGHT], from: 'one-gate' },
          { at: 10, enemies: [FLAME_SQUAD], from: 'one-gate' },
        ],
        // A heavy to face while a flamer comes round.
        [
          { at: 0, enemies: [HEAVY], from: 'one-gate' },
          { at: 6, enemies: [FLAME_SQUAD], from: 'one-gate' },
        ],
      ],
      // More than the others: what you bring into wave 5 decides it (P60).
      repair: 0.3,
    },
    {
      lineups: [
        // Two pushes, then a heavy.
        [
          { at: 0, enemies: [LIGHT, LIGHT], from: 'one-gate' },
          { at: 6, enemies: [LIGHT], from: 'one-gate' },
          { at: 12, enemies: [HEAVY], from: 'one-gate' },
        ],
        // One of everything, with time to deal with each.
        [
          { at: 0, enemies: [HEAVY], from: 'one-gate' },
          { at: 8, enemies: [LIGHT, LIGHT], from: 'one-gate' },
          { at: 16, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
        ],
        // Scouts to turn you round, then a heavy with company.
        [
          { at: 0, enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
          { at: 6, enemies: [HEAVY], from: 'one-gate' },
          { at: 10, enemies: [LIGHT], from: 'one-gate' },
        ],
        // A heavy with riflemen beside it, then a flamer.
        [
          { at: 0, enemies: [HEAVY, RIFLE_SQUAD], from: 'one-gate' },
          { at: 10, enemies: [FLAME_SQUAD], from: 'one-gate' },
        ],
        // A pair of tanks, a machine gun to pin you, then a heavy.
        [
          { at: 0, enemies: [LIGHT, LIGHT], from: 'one-gate' },
          { at: 6, enemies: [GUN_SQUAD], from: 'one-gate' },
          { at: 12, enemies: [HEAVY], from: 'one-gate' },
        ],
      ],
      repair: 0,
    },
  ],
};

/**
 * Endless waves (Brendan, 2026-12-26): past wave 5, each wave is a generated
 * fight about 15% harder than the one before, from wave 5's average score,
 * with a checkpoint after every fifth wave. Starting values for playing with.
 */
export const ENDLESS_WAVES: EndlessDef = {
  encounters: {
    squads: [
      { enemies: [LIGHT], from: 'one-gate' },
      { enemies: [LIGHT, LIGHT], from: 'one-gate' },
      { enemies: [LIGHT, LIGHT, LIGHT], from: 'spread' },
      { enemies: [SCOUT_CAR, SCOUT_CAR], from: 'one-gate' },
      { enemies: [HEAVY], from: 'one-gate' },
      { enemies: [HEAVY, LIGHT], from: 'one-gate' },
      { enemies: [RIFLE_SQUAD], from: 'one-gate' },
      { enemies: [ROCKET_TEAM], from: 'one-gate' },
      { enemies: [GUN_SQUAD], from: 'one-gate' },
      { enemies: [FLAME_SQUAD], from: 'one-gate' },
      { enemies: [HEAVY, RIFLE_SQUAD], from: 'one-gate' },
    ],
    groups: [2, 4],
    gap: [4, 10],
    mostEnemies: 7,
    mostOnFoot: 2,
    mostOf: [
      { enemy: HEAVY, count: 2 },
      { enemy: SCOUT_CAR, count: 4 },
    ],
    tolerance: 0.1,
    leeway: 4,
    tries: 2000,
  },
  growth: 1.15,
  checkpointEvery: 5,
  repair: 0.2,
};
