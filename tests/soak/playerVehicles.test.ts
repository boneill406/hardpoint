import { describe, expect, it } from 'vitest';
import { PLAYER_VEHICLES, STARTING_VEHICLE } from '../../src/sim/defs/playerVehicles';
import type { PilotKind } from './pilots';
import { soakRun } from './soakRun';

// The player's own vehicles (garage plan step 5) through the slice's waves,
// with the same rules checked every tick (`SOAK_SEEDS=` for more).

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const SEEDS = Math.max(1, Math.floor(Number(env.SOAK_SEEDS ?? 2) / 2));
const PILOTS: readonly PilotKind[] = ['hunter', 'wild'];

const RUNS = PLAYER_VEHICLES.filter(({ id }) => id !== STARTING_VEHICLE).flatMap(
  ({ id, vehicle }) =>
    PILOTS.flatMap((pilot) =>
      Array.from({ length: SEEDS }, (_, i) => ({ id, vehicle, pilot, seed: i + 1 })),
    ),
);

describe('soak: the player’s vehicles', () => {
  it.each(RUNS)(
    '$id, $pilot pilot, seed $seed: breaks no rule',
    async ({ vehicle, pilot, seed }) => {
      const result = await soakRun({ vehicle, pilot, seed, patient: false, stopAfter: 300 });
      expect(result.problems).toEqual([]);
    },
    60_000,
  );
});
