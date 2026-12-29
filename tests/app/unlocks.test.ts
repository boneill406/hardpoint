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
  boostCount,
  buyBoost,
  heldBoosts,
  spendBoost,
  type Unlocks,
  buyLivery,
  buyVehicle,
  ownedLivery,
  ownsLivery,
  ownsVehicle,
} from '../../src/app/unlocks';
import { STARTING_WEAPONS, WEAPON_COSTS, WEAPON_LINES } from '../../src/sim/defs/unlocks';
import { BOOST_CAP, BOOSTS } from '../../src/sim/defs/boosts';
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
    expect(Object.keys(WEAPON_LINES).sort()).toEqual(
      [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)].sort(),
    );
    expect(WEAPON_COSTS.flamethrower).toBeGreaterThanOrEqual(14);
  });
});

describe('boosts (boosts plan B2, B4)', () => {
  it('buys boosts with stars up to three of each, and spends one as a run starts', () => {
    let unlocks: Unlocks | undefined = earn(NO_UNLOCKS, 40);
    unlocks = buyBoost(unlocks, 'boost-rifles');
    expect(unlocks).toEqual({ stars: 34, bought: [], boosts: { 'boost-rifles': 1 } });
    unlocks = unlocks && buyBoost(unlocks, 'boost-rifles');
    unlocks = unlocks && buyBoost(unlocks, 'boost-rifles');
    expect(unlocks && boostCount(unlocks, 'boost-rifles')).toBe(BOOST_CAP);
    expect(unlocks && buyBoost(unlocks, 'boost-rifles')).toBeUndefined(); // at the cap
    expect(unlocks && buyBoost(unlocks, 'no-such')).toBeUndefined();
    expect(buyBoost(NO_UNLOCKS, 'boost-rifles')).toBeUndefined(); // no stars
    const spent = unlocks && spendBoost(unlocks, 'boost-rifles');
    expect(spent && boostCount(spent, 'boost-rifles')).toBe(2);
    expect(spendBoost(NO_UNLOCKS, 'boost-rifles')).toBe(NO_UNLOCKS);
  });

  it('keeps boosts through a weapon bought, lists those held in store order, and drops the last one spent', () => {
    const held = { stars: 20, bought: [], boosts: { 'boost-stars': 1, 'boost-rifles': 2 } };
    expect(buy(held, 'mortar')?.boosts).toEqual(held.boosts);
    expect(heldBoosts(held)).toEqual(['boost-rifles', 'boost-stars']);
    expect(spendBoost(held, 'boost-stars').boosts).toEqual({ 'boost-rifles': 2 });
  });

  it('reads saved boosts back: only ones sold, whole counts within the cap', () => {
    const saved = { stars: 1, bought: [], boosts: { 'boost-armor': 2 } };
    expect(parseUnlocks(serializeUnlocks(saved))).toEqual(saved);
    expect(
      parseUnlocks(
        '{"stars":0,"bought":[],"boosts":{"boost-armor":9,"gone":1,"boost-coolant":0.5}}',
      ),
    ).toEqual({ stars: 0, bought: [], boosts: { 'boost-armor': BOOST_CAP } });
  });

  it('sells every boost at a price, each id once', () => {
    const ids = BOOSTS.map((boost) => boost.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const boost of BOOSTS) {
      expect(boost.price, boost.id).toBeGreaterThan(0);
    }
  });
});

describe('vehicles', () => {
  it('are bought with stars, once each, and kept; the tank is everyone’s', () => {
    const start = { stars: 30, bought: [] };
    expect(ownsVehicle(start, 'tank')).toBe(true);
    expect(ownsVehicle(start, 'scout')).toBe(false);
    const after = buyVehicle(start, 'scout');
    expect(after).toEqual({ stars: 15, bought: [], vehicles: ['scout'] });
    if (after === undefined) {
      throw new Error('not bought');
    }
    expect(buyVehicle(after, 'scout')).toBeUndefined();
    expect(buyVehicle(after, 'heavy')).toBeUndefined(); // 25, and 15 left
    expect(buyVehicle(after, 'tank')).toBeUndefined();
    expect(parseUnlocks(serializeUnlocks(after))).toEqual(after);
    const odd = JSON.stringify({ stars: 1, bought: [], vehicles: ['scout', 'gone', 'tank', 3] });
    expect(parseUnlocks(odd).vehicles).toEqual(['scout']);
  });

  it('sells paints and decals once each, and wears only what you have', () => {
    const navy = buyLivery({ stars: 5, bought: [] }, 'paint-navy');
    expect(navy).toMatchObject({ stars: 1, liveries: ['paint-navy'] });
    expect(buyLivery(navy ?? NO_UNLOCKS, 'paint-navy')).toBeUndefined();
    expect(buyLivery(navy ?? NO_UNLOCKS, 'decal-star')).toBeUndefined(); // 2 stars, and 1 left
    expect(buyLivery({ stars: 99, bought: [] }, 'paint-olive')).toBeUndefined();
    expect(ownsLivery(NO_UNLOCKS, 'paint-olive')).toBe(true);
    const worn = { paint: 'paint-navy', decal: 'decal-skull' };
    expect(ownedLivery(worn, navy ?? NO_UNLOCKS)).toEqual({ paint: 'paint-navy' });
    expect(ownedLivery(worn, NO_UNLOCKS, true)).toEqual(worn);
    expect(parseUnlocks(serializeUnlocks(navy ?? NO_UNLOCKS))).toEqual(navy);
    expect(parseUnlocks('{"stars":1,"bought":[],"liveries":["gone","paint-olive"]}')).toEqual({
      stars: 1,
      bought: [],
    });
  });
});
