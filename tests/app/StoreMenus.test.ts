import { describe, expect, it } from 'vitest';
import { mountOf, StoreMenus } from '../../src/app/StoreMenus';
import type { Unlocks } from '../../src/app/unlocks';
import { STARTING_WEAPONS, WEAPON_COSTS } from '../../src/sim/defs/unlocks';
import { BOOSTS } from '../../src/sim/defs/boosts';
import { WEAPONS } from '../../src/sim/defs/weapons';
import type { MenuCard } from '../../src/ui/MenuScreen';

function store(unlocks: Unlocks, canTry = true): StoreMenus {
  const look = {
    unlocks: () => unlocks,
    weaponPicture: (id: string) => `picture of ${id}`,
    boostPicture: (id: string) => `drawing of ${id}`,
  };
  return new StoreMenus(look, canTry);
}

const cardsOf = (menu: StoreMenus): MenuCard[] =>
  menu.content().items.filter((item): item is MenuCard => typeof item === 'object');

const open = (menu: StoreMenus, tab: number, name: string): void => {
  menu.turnTo(tab);
  menu.choose(cardsOf(menu).findIndex(({ label }) => label === name));
};

describe('StoreMenus', () => {
  it('has every weapon and boost on exactly one tab, the weapons by mount', () => {
    const menu = store({ stars: 0, bought: [] });
    const names = [0, 1, 2, 3].flatMap((tab) => {
      menu.turnTo(tab);
      return cardsOf(menu).map(({ label }) => label);
    });
    const weapons = [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)];
    expect(names.sort()).toEqual(
      [...weapons.map((id) => WEAPONS[id]?.name), ...BOOSTS.map(({ name }) => name)].sort(),
    );
    expect(mountOf('railgun')).toBe('primary');
    expect(mountOf('machine-gun')).toBe('secondary');
    expect(mountOf('sentry-turret')).toBe('utility');
  });

  it('says on each card whether it is yours, its price, and when it costs too much', () => {
    const cards = cardsOf(store({ stars: 10, bought: ['railgun'] }));
    const card = (name: string): MenuCard | undefined => cards.find(({ label }) => label === name);
    expect(card('Light cannon')).toMatchObject({ note: 'Yours', state: 'owned' });
    expect(card('Railgun')).toMatchObject({ note: 'Yours', picture: 'picture of railgun' });
    expect(card('Autocannon')?.note).toBe('9 ★');
    expect(card('Autocannon')?.state).toBeUndefined();
    expect(card('Laser')).toMatchObject({ note: '22 ★', state: 'short' });
  });

  it('buys only from the card’s own page, which says what is left', () => {
    const menu = store({ stars: 10, bought: [] });
    open(menu, 0, 'Autocannon');
    expect(menu.content().lines).toEqual(['10 ★ to spend · 1 ★ left after it']);
    expect(menu.content().items).toEqual(['Buy · 9 ★', 'Try it', 'Back']);
    expect(menu.choose(0)).toEqual({ kind: 'buyWeapon', id: 'autocannon' });
    expect(menu.choose(1)).toEqual({ kind: 'try', id: 'autocannon' });
    expect(menu.choose(2)).toEqual({ kind: 'none' });
    expect(menu.content().tabs?.selected).toBe(0); // back on the cards
  });

  it('one too dear says how many stars it still needs; one bought only offers trying', () => {
    const menu = store({ stars: 20, bought: ['laser'] });
    open(menu, 0, 'Railgun');
    expect(menu.content().items[0]).toBe('Needs 5 ★ more');
    menu.back();
    open(menu, 0, 'Laser');
    expect(menu.content().items).toEqual(['Try it', 'Back']);
  });

  it('a co-op lobby’s Store has no Try it, which would leave the room', () => {
    const menu = store({ stars: 20, bought: [] }, false);
    open(menu, 0, 'Laser');
    expect(menu.content().items).toEqual(['Needs 2 ★ more', 'Back']);
  });

  it('boosts show how many are held and stop at three', () => {
    const menu = store({ stars: 50, bought: [], boosts: { 'boost-rifles': 2, 'boost-guns': 3 } });
    menu.turnTo(3);
    expect(cardsOf(menu)[0]?.note).toBe('6 ★ · 2 held');
    expect(cardsOf(menu)[1]).toMatchObject({ note: '3 held', state: 'owned' });
    menu.choose(0);
    expect(menu.choose(0)).toEqual({ kind: 'buyBoost', id: 'boost-rifles' });
    menu.back();
    menu.choose(1);
    expect(menu.content().items).toEqual(['Back']);
  });

  it('opens straight on a weapon’s page after trying it, and Esc goes back a step at a time', () => {
    const menu = store({ stars: 0, bought: [] });
    menu.show('smoke-launcher');
    expect(menu.content().details?.[0]?.title).toBe('Smoke launcher');
    expect(menu.back()).toEqual({ kind: 'none' });
    expect(menu.content().tabs?.selected).toBe(2);
    expect(menu.back()).toEqual({ kind: 'leave' });
  });
});
