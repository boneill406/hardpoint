import { describe, expect, it } from 'vitest';
import { MAX_WAVE } from '../../../src/app/debugParams';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { HEAVY } from '../../../src/sim/defs/enemies';
import { SLICE_WAVES } from '../../../src/sim/defs/waves';

function wholeTicks(seconds: number): boolean {
  const ticks = seconds / TICK_SECONDS;
  return Math.abs(ticks - Math.round(ticks)) < 1e-9;
}

const ALL_GROUPS = SLICE_WAVES.waves.flatMap((wave) => wave.lineups.flat());

// Invariants any wave tuning must keep (M5 plan D2), not the values themselves.
describe('SLICE_WAVES', () => {
  it('has five waves (GDD §2), matching ?wave= range, each with at least one lineup', () => {
    expect(SLICE_WAVES.waves).toHaveLength(MAX_WAVE);
    for (const wave of SLICE_WAVES.waves) {
      expect(wave.lineups.length).toBeGreaterThan(0);
    }
  });

  it('no heavy before wave 3, and one in every version of wave 5 (M7-2b)', () => {
    const heavies = SLICE_WAVES.waves.map((wave) =>
      wave.lineups.map((lineup) => lineup.flatMap((group) => group.enemies).includes(HEAVY)),
    );
    expect(heavies[0]?.some(Boolean)).toBe(false);
    expect(heavies[1]?.some(Boolean)).toBe(false);
    expect(heavies[4]?.every(Boolean)).toBe(true);
  });

  it('times every phase and group in whole ticks', () => {
    const { banner, warning, cleared, breather } = SLICE_WAVES.timing;
    for (const seconds of [banner, warning, cleared, breather]) {
      expect(wholeTicks(seconds)).toBe(true);
    }
    for (const group of ALL_GROUPS) {
      expect(wholeTicks(group.at)).toBe(true);
    }
  });

  it('only asks for groups the arena can place: ≤ 2 at one gate, ≤ one per gate when spread, named gates exist', () => {
    const gates = SLICE_ARENA.gates.map((gate) => gate.name);
    for (const group of ALL_GROUPS) {
      expect(group.enemies.length).toBeGreaterThanOrEqual(1);
      expect(group.enemies.length).toBeLessThanOrEqual(
        group.from === 'one-gate' ? 2 : gates.length,
      );
      if (group.gate !== undefined) {
        expect(group.from).toBe('one-gate');
        expect(gates).toContain(group.gate);
      }
    }
  });

  it('repairs between 0 and 100 % of max armor', () => {
    for (const wave of SLICE_WAVES.waves) {
      expect(wave.repair).toBeGreaterThanOrEqual(0);
      expect(wave.repair).toBeLessThanOrEqual(1);
    }
  });
});
