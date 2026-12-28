import { describe, expect, it } from 'vitest';
import { starsLine, summaryItems, UNLOCK_ORDER, unlocksMenu } from '../../src/app/progressMenus';

describe('progress menus', () => {
  it('lists every weapon for sale with its price, the bought ones ticked, then Back', () => {
    const menu = unlocksMenu({ stars: 3, bought: ['autocannon'] });
    expect(menu.items).toHaveLength(UNLOCK_ORDER.length + 1);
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
    expect(menu.hints?.[UNLOCK_ORDER.length]).toBeUndefined();
  });

  it('puts Loadout and Unlocks on the summary only when they apply', () => {
    expect(summaryItems(false, false)).toEqual(['Restart', 'Title']);
    expect(summaryItems(true, true)).toEqual(['Restart', 'Loadout', 'Store', 'Title']);
    expect(starsLine(4, { stars: 9, bought: [] })).toBe('+4 ★ this run · 9 ★ to spend');
  });
});
