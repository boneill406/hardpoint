import { describe, expect, it } from 'vitest';
import {
  FLAME_SQUAD,
  GUN_SQUAD,
  LIGHT,
  RIFLE_SQUAD,
  ROCKET_TEAM,
  SCOUT_CAR,
} from '../../src/sim/defs/enemies';
import { SLICE_WAVES } from '../../src/sim/defs/waves';
import type { WaveSurvivalDef } from '../../src/sim/modes/WaveDef';
import type { PilotKind } from './pilots';
import { soakRun, type SoakOptions } from './soakRun';

// Squads on foot among the vehicles, played and checked like the slice's own
// runs (infantry plan). `INFANTRY_SEEDS=40 npx vitest run tests/soak/infantry.test.ts`
// plays many more.

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const SEEDS = Number(env.INFANTRY_SEEDS ?? 2);
const PILOTS: readonly PilotKind[] = ['hunter', 'wild'];

const WAVES: WaveSurvivalDef = {
  ...SLICE_WAVES,
  waves: [
    { lineups: [[{ at: 0, enemies: [RIFLE_SQUAD], from: 'one-gate' }]], repair: 0.2 },
    {
      lineups: [
        [
          { at: 0, enemies: [ROCKET_TEAM, GUN_SQUAD], from: 'one-gate' },
          { at: 3, enemies: [LIGHT], from: 'one-gate' },
        ],
      ],
      repair: 0.2,
    },
    {
      lineups: [
        [
          { at: 0, enemies: [LIGHT, RIFLE_SQUAD], from: 'one-gate' },
          { at: 4, enemies: [FLAME_SQUAD, SCOUT_CAR], from: 'one-gate' },
          { at: 8, enemies: [ROCKET_TEAM, GUN_SQUAD, LIGHT], from: 'spread' },
        ],
      ],
      repair: 0,
    },
  ],
};

const RUNS: readonly SoakOptions[] = Array.from({ length: SEEDS }, (_, i) => i + 1).flatMap(
  (seed) =>
    PILOTS.flatMap((pilot) =>
      [false, true].map((patient) => ({ seed, pilot, patient, waves: WAVES })),
    ),
);

describe('soak: squads on foot among the vehicles', () => {
  it.each(RUNS)(
    'seed $seed, $pilot pilot, patient $patient: plays to the end and breaks no rule',
    async (options) => {
      const result = await soakRun(options);
      expect(result.problems).toEqual([]);
      expect(result.outcome).not.toBe('unfinished');
    },
    60_000,
  );
});
