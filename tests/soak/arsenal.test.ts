import { describe, expect, it } from 'vitest';
import { CHASSIS, playerVehicle, type ChassisName } from '../../src/app/playerVehicle';
import { slotsOn, type WeaponChoice } from '../../src/app/weaponChoice';
import { WEAPONS } from '../../src/sim/defs/weapons';
import type { WeaponSlot } from '../../src/sim/vehicles/VehicleDef';
import type { PilotKind } from './pilots';
import { soakRun, type SoakOptions } from './soakRun';

// Every weapon on every vehicle that can carry it (M7-4b), through whole runs
// of the slice's waves, with the same rules checked every tick. One loadout
// in an ordinary test run; `npm run soak:arsenal` plays them all (288 runs, ~4 min;
// `ARSENAL_SEEDS=` for more). Even seeds fight close up. Runs stop after 5 minutes:
// a pilot lobbing grenades at a circling scout may never hit it.

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const ALL = env.ARSENAL === 'all';
const SEEDS = Number(env.ARSENAL_SEEDS ?? 2);
const PILOTS: readonly PilotKind[] = ['hunter', 'wild'];
const SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'utility'];

/** Enough loadouts for `chassis` that every weapon it can carry is in at least one, in each slot it fits. */
function loadouts(chassis: ChassisName): WeaponChoice[] {
  const vehicle = playerVehicle(chassis);
  const bySlot = SLOTS.map((slot) => ({
    slot,
    ids: Object.entries(WEAPONS)
      .filter(([, def]) => slotsOn(vehicle, def).includes(slot))
      .map(([id]) => id),
  })).filter(({ ids }) => ids.length > 0);
  const count = Math.max(...bySlot.map(({ ids }) => ids.length));
  return Array.from({ length: count }, (_, i) =>
    Object.fromEntries(bySlot.map(({ slot, ids }) => [slot, ids[i % ids.length]])),
  );
}

const RUNS = CHASSIS.flatMap((chassis) =>
  loadouts(chassis).flatMap((weapons, i) =>
    PILOTS.flatMap((pilot) =>
      Array.from({ length: SEEDS }, (_, n): SoakOptions & { readonly name: string } => ({
        name: `${chassis} ${Object.values(weapons).join(' + ')}`,
        seed: i * SEEDS + n + 1,
        pilot,
        patient: false,
        tough: true,
        stopAfter: 300,
        chassis,
        weapons,
      })),
    ),
  ),
);

describe('soak: every weapon on every vehicle', () => {
  it.each(ALL ? RUNS : RUNS.slice(0, 2))(
    '$name, $pilot pilot, seed $seed: breaks no rule, and every weapon fires',
    async (options) => {
      const result = await soakRun(options);
      expect(result.problems).toEqual([]);
      const silent = Object.values(options.weapons ?? {}).filter(
        (id) => !result.shots.has(WEAPONS[id]?.name ?? id),
      );
      expect(silent).toEqual([]);
    },
    120_000,
  );
});
