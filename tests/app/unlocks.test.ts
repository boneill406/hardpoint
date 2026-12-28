import { describe, expect, it } from 'vitest';
import {
  buy,
  earn,
  hasUnlocked,
  NO_UNLOCKS,
  parseUnlocks,
  serializeUnlocks,
  starsFor,
  unlockedWeapons,
} from '../../src/app/unlocks';
import { STARTING_WEAPONS, WEAPON_COSTS, WEAPON_LINES } from '../../src/sim/defs/unlocks';
import { WEAPONS } from '../../src/sim/defs/weapons';

describe('unlocks', () => {
  it('a campaign earns a star a room, a wave run one per five waves; both a star per 25 kills and 3 for a win', () => {
    expect(starsFor({ rooms: 4, waves: 0, kills: 60, won: false })).toBe(6);
    expect(starsFor({ rooms: 0, waves: 12, kills: 24, won: false })).toBe(2);
    expect(starsFor({ rooms: 9, waves: 0, kills: 0, won: true })).toBe(12);
  });

  it('buys a weapon with stars, once, and never past what you have', () => {
    const rich = earn(NO_UNLOCKS, 12);
    const bought = buy(rich, 'autocannon');
    expect(bought).toEqual({ stars: 3, bought: ['autocannon'] });
    expect(bought && buy(bought, 'autocannon')).toBeUndefined();
    expect(bought && buy(bought, 'railgun')).toBeUndefined();
    expect(buy(rich, 'light-cannon')).toBeUndefined(); // yours from the start
    expect(bought && unlockedWeapons(bought)).toEqual([...STARTING_WEAPONS, 'autocannon']);
    expect(hasUnlocked(NO_UNLOCKS)).toBe(false);
    expect(bought && hasUnlocked(bought)).toBe(true);
  });

  it('reads back what it saved, and treats anything unreadable as a fresh start', () => {
    const saved = { stars: 3, bought: ['mortar', 'laser'] };
    expect(parseUnlocks(serializeUnlocks(saved))).toEqual(saved);
    expect(parseUnlocks(null)).toEqual(NO_UNLOCKS);
    expect(parseUnlocks('not json')).toEqual(NO_UNLOCKS);
    expect(parseUnlocks('{"stars":-4,"bought":["mortar","mortar","no-such",7]}')).toEqual({
      stars: 0,
      bought: ['mortar'],
    });
  });

  it('prices every weapon but the starting ones', () => {
    for (const id of Object.keys(WEAPONS)) {
      expect(STARTING_WEAPONS.includes(id) || id in WEAPON_COSTS, id).toBe(true);
    }
    for (const id of [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)]) {
      expect(WEAPONS[id], id).toBeDefined();
    }
  });

  it('lists prices cheapest first, each weapon with its store line, the flamethrower no longer cheap', () => {
    const prices = Object.values(WEAPON_COSTS);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(Object.keys(WEAPON_LINES).sort()).toEqual(Object.keys(WEAPON_COSTS).sort());
    expect(WEAPON_COSTS.flamethrower).toBeGreaterThanOrEqual(14);
  });
});
