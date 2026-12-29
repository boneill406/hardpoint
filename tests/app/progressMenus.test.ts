import { describe, expect, it } from 'vitest';
import { boostChoice, nextBoost, starsLine, summaryItems } from '../../src/app/progressMenus';

describe('progress menus', () => {
  it('puts Loadout and Unlocks on the summary only when they apply', () => {
    expect(summaryItems(false, false)).toEqual(['Restart', 'Title']);
    expect(summaryItems(true, true)).toEqual(['Restart', 'Loadout', 'Store', 'Title']);
    expect(starsLine(4, { stars: 9, bought: [] })).toBe('+4 ★ this run · 9 ★ to spend');
  });

  it("the loadout's Boost row steps None, then each boost held, round", () => {
    const unlocks = { stars: 0, bought: [], boosts: { 'boost-stars': 1, 'boost-armor': 3 } };
    expect(boostChoice(unlocks, undefined)).toEqual({ label: 'Boost', value: 'None' });
    expect(boostChoice(unlocks, 'boost-armor').value).toBe('Thicker armor (3)');
    expect(nextBoost(unlocks, undefined, 1)).toBe('boost-armor');
    expect(nextBoost(unlocks, 'boost-armor', 1)).toBe('boost-stars');
    expect(nextBoost(unlocks, 'boost-stars', 1)).toBeUndefined();
    expect(nextBoost(unlocks, undefined, -1)).toBe('boost-stars');
    expect(boostChoice({ stars: 0, bought: [] }, 'boost-armor').value).toBe('None'); // none left
  });

  it('the star line says when a star booster doubled the run', () => {
    expect(starsLine(8, { stars: 20, bought: [] }, 2)).toBe(
      '+8 ★ this run (star booster ×2) · 20 ★ to spend',
    );
  });
});
