import { describe, expect, it } from 'vitest';
import type { PilotKind } from './pilots';
import { soakRun, type SoakOptions } from './soakRun';

// Whole runs of the slice, checked every tick (M7-4a). A few seeds in every
// test run; `npm run soak` plays many more. To replay a failure, run its seed
// and pilot here alone (`SOAK_FROM=36 SOAK_SEEDS=1 npm run soak`).

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const FROM = Number(env.SOAK_FROM ?? 1);
const SEEDS = Number(env.SOAK_SEEDS ?? 2);
const PILOTS: readonly PilotKind[] = ['hunter', 'wild'];

const RUNS: readonly SoakOptions[] = Array.from({ length: SEEDS }, (_, i) => FROM + i).flatMap(
  (seed) => PILOTS.flatMap((pilot) => [false, true].map((patient) => ({ seed, pilot, patient }))),
);

describe('soak: whole runs of the slice', () => {
  it.each(RUNS)(
    'seed $seed, $pilot pilot, patient $patient: plays to the end and breaks no rule',
    async (options) => {
      const result = await soakRun(options);
      expect(result.problems).toEqual([]);
      expect(result.outcome).not.toBe('unfinished');
      if (options.patient) {
        expect(result.outcome).toBe('victory');
      }
    },
    60_000,
  );
});
