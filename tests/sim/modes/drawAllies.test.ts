import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/sim/core/Rng';
import { ALLIES } from '../../../src/sim/defs/allies';
import { HEAVY, LIGHT, RIFLE_SQUAD, SCOUT_CAR } from '../../../src/sim/defs/enemies';
import { allyPowerLimit, allyTier, drawAllies, unitPower } from '../../../src/sim/modes/drawAllies';
import type { EnemyDef } from '../../../src/sim/modes/WaveDef';

const power = (units: readonly EnemyDef[]): number =>
  units.reduce((sum, unit) => sum + unitPower(unit), 0);

describe('drawAllies', () => {
  it('tiers are five waves each: waves 1 to 5 are tier 1, 6 to 10 tier 2', () => {
    expect([1, 5, 6, 10, 11].map(allyTier)).toEqual([1, 1, 2, 2, 3]);
  });

  it('a power limit rises by the same amount each tier', () => {
    expect([1, 2, 3].map((tier) => allyPowerLimit(ALLIES, tier))).toEqual([20, 38, 56]);
  });

  it('never spends past the budget, and stops only when nothing else fits', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const units = drawAllies(new Rng(seed), ALLIES, 3, 56, 6);
      const left = 56 - power(units);
      expect(left).toBeGreaterThanOrEqual(0);
      if (units.length < 6) {
        expect(left).toBeLessThan(unitPower(SCOUT_CAR)); // the cheapest kind
      }
    }
  });

  it('tier 1 brings squads only; tanks come from tier 2, heavies from tier 3', () => {
    const kinds = (tier: number): Set<string> => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const budget = allyPowerLimit(ALLIES, tier);
        drawAllies(new Rng(seed), ALLIES, tier, budget, 6).forEach((u) => seen.add(u.vehicle.name));
      }
      return seen;
    };
    const first = kinds(1);
    expect([...first].every((name) => name !== LIGHT.vehicle.name)).toBe(true);
    expect(first.has(RIFLE_SQUAD.vehicle.name)).toBe(true);
    expect(kinds(2).has(LIGHT.vehicle.name)).toBe(true);
    expect(kinds(2).has(HEAVY.vehicle.name)).toBe(false);
    expect(kinds(3).has(HEAVY.vehicle.name)).toBe(true);
  });

  it('the same budget comes divided differently from one seed to another', () => {
    const mixes = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const units = drawAllies(new Rng(seed), ALLIES, 2, 38, 6);
      mixes.add(units.map((u) => u.vehicle.name).join(','));
    }
    expect(mixes.size).toBeGreaterThan(3);
  });

  it('brings no more units than there is room for', () => {
    expect(drawAllies(new Rng(3), ALLIES, 2, 1000, 2)).toHaveLength(2);
    expect(drawAllies(new Rng(3), ALLIES, 2, 1000, 0)).toEqual([]);
  });
});
