import { describe, expect, it } from 'vitest';
import { WAVE_MAP_NAMES, WAVE_MAPS, type WaveMapName } from '../../src/sim/defs/waveMaps';
import { soakRun } from './soakRun';

// A whole wave run on each of the room sketcher's maps (`?map=`), checked every tick as the
// slice's are: a patient run (enemies live, drive about and crowd) and a hunting one.
// `npm test` plays two of them; `MAP_SOAK=all` (set by `npm run soak`) plays all 18.

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
interface MapRun {
  readonly name: WaveMapName;
  readonly patient: boolean;
}
const EVERY: readonly MapRun[] = WAVE_MAP_NAMES.flatMap((name) =>
  [false, true].map((patient) => ({ name, patient })),
);
/** The tightest map with enemies crowding, and the most open one hunted. */
const QUICK: readonly MapRun[] = [
  { name: 'corridors', patient: true },
  { name: 'pillar-forest', patient: false },
];

describe('soak: whole wave runs on each wave map', () => {
  it.each(env.MAP_SOAK === 'all' ? EVERY : QUICK)(
    '$name, patient $patient: plays to the end and breaks no rule',
    async ({ name, patient }) => {
      const result = await soakRun({ seed: 1, pilot: 'hunter', patient, arena: WAVE_MAPS[name] });
      expect(result.problems).toEqual([]);
      expect(result.outcome).not.toBe('unfinished');
      if (patient) {
        expect(result.outcome).toBe('victory');
      }
    },
    60_000,
  );
});
