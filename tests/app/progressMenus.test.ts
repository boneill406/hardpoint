import { describe, expect, it } from 'vitest';
import { starsLine, summaryItems } from '../../src/app/progressMenus';

describe('progress menus', () => {
  it('puts the Garage on the summary only when there is something to fit or buy', () => {
    expect(summaryItems(false)).toEqual(['Restart', 'Title']);
    expect(summaryItems(true)).toEqual(['Restart', 'Garage', 'Title']);
    expect(starsLine(4, { stars: 9, bought: [] })).toBe('+4 ★ this run · 9 ★ to spend');
  });

  it('the star line says when a star booster doubled the run', () => {
    expect(starsLine(8, { stars: 20, bought: [] }, 2)).toBe(
      '+8 ★ this run (star booster ×2) · 20 ★ to spend',
    );
  });
});
