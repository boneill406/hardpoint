import { describe, expect, it } from 'vitest';
import {
  boostChoice,
  boostsMenu,
  nextBoost,
  starsLine,
  summaryItems,
  UNLOCK_ORDER,
  unlocksMenu,
} from '../../src/app/progressMenus';
import { BOOSTS } from '../../src/sim/defs/boosts';

describe('progress menus', () => {
  it('lists every weapon for sale with its price, the bought ones ticked, then Back', () => {
    const menu = unlocksMenu({ stars: 3, bought: ['autocannon'] });
    expect(menu.items).toHaveLength(UNLOCK_ORDER.length + 2);
    expect(menu.items.at(-2)).toBe('Boosts ▸');
    expect(menu.items.at(-1)).toBe('Back');
    expect(menu.items).toContain('Autocannon ✓');
    expect(menu.items).toContain('Grenade launcher · 5 ★');
    expect(menu.items).toContain('Railgun · 25 ★');
    expect(menu.lines?.[0]).toBe('3 ★ to spend · Enter buys');
  });

  it('gives each weapon a line for when it is highlighted, and Back none', () => {
    const menu = unlocksMenu({ stars: 0, bought: [] });
    const flamer = UNLOCK_ORDER.indexOf('flamethrower');
    expect(menu.hints?.[flamer]).toContain('fire');
    expect(menu.hints?.[UNLOCK_ORDER.length + 1]).toBeUndefined();
  });

  it('puts Loadout and Unlocks on the summary only when they apply', () => {
    expect(summaryItems(false, false)).toEqual(['Restart', 'Title']);
    expect(summaryItems(true, true)).toEqual(['Restart', 'Loadout', 'Store', 'Title']);
    expect(starsLine(4, { stars: 9, bought: [] })).toBe('+4 ★ this run · 9 ★ to spend');
  });

  it('the boosts page lists each boost with its price and how many are held, its line when highlighted', () => {
    const menu = boostsMenu({ stars: 7, bought: [], boosts: { 'boost-rifles': 2 } });
    expect(menu.title).toBe('BOOSTS');
    expect(menu.items).toHaveLength(BOOSTS.length + 1);
    expect(menu.items[0]).toBe('Rifle squad · 6 ★ · 2/3');
    expect(menu.items[1]).toBe('Machine-gun squad · 8 ★');
    expect(menu.hints?.[0]).toBe('A rifle squad joins you for the match');
    expect(menu.lines?.[0]).toBe('7 ★ to spend · Enter buys one');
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
