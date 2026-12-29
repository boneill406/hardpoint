import { describe, expect, it } from 'vitest';
import { GarageMenus } from '../../src/app/GarageMenus';
import type { Unlocks } from '../../src/app/unlocks';
import { carriedBy, type WeaponChoice } from '../../src/app/weaponChoice';
import { BOOSTS } from '../../src/sim/defs/boosts';
import { STARTING_WEAPONS, WEAPON_COSTS } from '../../src/sim/defs/unlocks';
import { PLAYER_TANK, SCOUT } from '../../src/sim/defs/vehicles';
import { WEAPONS } from '../../src/sim/defs/weapons';
import type { Livery, VehicleDef } from '../../src/sim/vehicles/VehicleDef';
import type { MenuCard } from '../../src/ui/MenuScreen';

interface Setup {
  readonly unlocks?: Unlocks;
  readonly vehicle?: VehicleDef;
  readonly driving?: string;
  readonly choice?: WeaponChoice;
  readonly boost?: string;
  readonly livery?: Livery;
  readonly everything?: boolean;
  readonly canTry?: boolean;
}

function garage(setup: Setup = {}): GarageMenus {
  const vehicle = setup.vehicle ?? PLAYER_TANK;
  return new GarageMenus(
    {
      unlocks: () => setup.unlocks ?? { stars: 0, bought: [] },
      vehicle: () => vehicle,
      driving: () => setup.driving,
      fitted: () => carriedBy(vehicle, setup.choice ?? {}),
      boost: () => setup.boost,
      livery: () => setup.livery ?? {},
      everything: setup.everything ?? false,
      weaponPicture: (id) => `picture of ${id}`,
      boostPicture: (id) => `drawing of ${id}`,
      vehiclePicture: (def, { paint, decal }) =>
        [def.name, paint, decal].filter((part) => part !== undefined).join(' + '),
      decalPicture: (id) => `drawing of ${id}`,
    },
    setup.canTry ?? true,
  );
}

const cardsOf = (menu: GarageMenus): MenuCard[] =>
  menu.content().items.filter((item): item is MenuCard => typeof item === 'object');
const names = (menu: GarageMenus): string[] => cardsOf(menu).map(({ label }) => label);
const card = (menu: GarageMenus, name: string): MenuCard | undefined =>
  cardsOf(menu).find(({ label }) => label === name);
const tabTo = (menu: GarageMenus, name: string): void =>
  menu.turnTo(menu.content().tabs?.names.indexOf(name) ?? -1);
/** Chooses the card called `name` on tab `tab`. */
const pick = (menu: GarageMenus, tab: string, name: string): ReturnType<GarageMenus['choose']> => {
  tabTo(menu, tab);
  return menu.choose(names(menu).indexOf(name));
};

describe('GarageMenus', () => {
  it('opens on your vehicle: what each mount carries, the boost, and Start highlighted', () => {
    const menu = garage({ choice: { primary: 'laser' }, unlocks: { stars: 4, bought: ['laser'] } });
    menu.enter('Start');
    const content = menu.content();
    expect(content.items.at(-1)).toBe('Start');
    expect(content.selected).toBe(content.items.length - 1);
    expect(cardsOf(menu).map(({ label, note }) => [label, note])).toEqual([
      ['primary', 'Laser'],
      ['secondary', 'Machine gun'],
      ['utility', 'Mine layer'],
      ['boost', 'None'],
    ]);
    expect(content.details?.at(-1)?.title).toBe('Medium tank');
    expect(menu.choose(4)).toEqual({ kind: 'done' });
    expect(menu.choose(1)).toEqual({ kind: 'none' });
    expect(menu.content().tabs?.names[menu.content().tabs?.selected ?? -1]).toBe('secondary');
  });

  it('has every weapon the tank can carry on a tab, and the boosts on theirs', () => {
    const menu = garage();
    const shown = new Set(
      ['primary', 'secondary', 'utility'].flatMap((tab) => {
        tabTo(menu, tab);
        return names(menu);
      }),
    );
    const all = [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)].map((id) => WEAPONS[id]?.name);
    expect([...shown].sort()).toEqual([...all].sort());
    tabTo(menu, 'boosts');
    expect(names(menu)).toEqual(BOOSTS.map(({ name }) => name));
  });

  it('leaves out mounts the vehicle lacks, and weapons too big for it', () => {
    const menu = garage({ vehicle: SCOUT });
    expect(menu.content().tabs?.names).toEqual(['loadout', 'primary', 'boosts']);
    tabTo(menu, 'primary');
    expect(names(menu)).not.toContain('Light cannon');
  });

  it('fits a weapon of yours at once; the one fitted opens its page', () => {
    const menu = garage({ unlocks: { stars: 10, bought: ['railgun'] } });
    expect(pick(menu, 'primary', 'Railgun')).toEqual({
      kind: 'fit',
      slot: 'primary',
      id: 'railgun',
    });
    expect(card(menu, 'Light cannon')).toMatchObject({ note: 'Equipped', state: 'equipped' });
    expect(card(menu, 'Railgun')).toMatchObject({ note: 'Owned', state: 'owned' });
    expect(pick(menu, 'primary', 'Light cannon')).toEqual({ kind: 'none' });
    expect(menu.content().items).toEqual(['Try it', 'Back']);
  });

  it('buys and fits only from the card’s own page', () => {
    const menu = garage({ unlocks: { stars: 10, bought: [] } });
    expect(pick(menu, 'primary', 'Autocannon')).toEqual({ kind: 'none' });
    expect(menu.content().items).toEqual(['Buy and equip · 9 ★', 'Try it', 'Back']);
    expect(menu.choose(0)).toEqual({ kind: 'buyWeapon', slot: 'primary', id: 'autocannon' });
    expect(menu.choose(1)).toEqual({ kind: 'try', id: 'autocannon', tab: 'primary' });
    menu.back();
    expect(card(menu, 'Laser')).toMatchObject({ note: '22 ★', state: 'short' });
    pick(menu, 'primary', 'Laser');
    expect(menu.content().items[0]).toBe('Needs 12 ★ more');
    expect(menu.choose(0)).toEqual({ kind: 'none' });
  });

  it('drives a vehicle of yours at once, and sells the others from their own page', () => {
    const unlocks = { stars: 30, bought: [], vehicles: ['scout'] };
    const menu = garage({ unlocks, driving: 'tank' });
    expect(cardsOf(menu)[0]).toMatchObject({ label: 'vehicle', note: 'Medium tank' });
    tabTo(menu, 'vehicle');
    expect(cardsOf(menu).map(({ label, note }) => [label, note])).toEqual([
      ['Medium tank', 'Equipped'],
      ['Scout', 'Owned'],
      ['Heavy tank', '25 ★'],
      ['Walker', '35 ★'],
    ]);
    expect(pick(menu, 'vehicle', 'Scout')).toEqual({ kind: 'drive', id: 'scout' });
    pick(menu, 'vehicle', 'Heavy tank');
    expect(menu.content().items).toEqual(['Buy and drive · 25 ★', 'Try it', 'Back']);
    expect(menu.choose(0)).toEqual({ kind: 'buyVehicle', id: 'heavy' });
    expect(menu.choose(1)).toEqual({ kind: 'try', id: 'heavy', tab: 'vehicle' });
    expect(garage().content().tabs?.names).not.toContain('vehicle'); // `?chassis=` says
  });

  it('takes a boost you hold into the next match, or leaves it out; at most three held', () => {
    const unlocks = { stars: 50, bought: [], boosts: { 'boost-rifles': 2, 'boost-guns': 3 } };
    const menu = garage({ unlocks, boost: 'boost-guns' });
    tabTo(menu, 'boosts');
    expect(cardsOf(menu)[0]).toMatchObject({ note: 'Owned · 2', state: 'owned' });
    expect(cardsOf(menu)[1]).toMatchObject({ note: 'Equipped · 1 of 3', state: 'equipped' });
    menu.choose(0);
    expect(menu.choose(0)).toEqual({ kind: 'takeBoost', id: 'boost-rifles' });
    expect(menu.choose(1)).toEqual({ kind: 'buyBoost', id: 'boost-rifles' });
    menu.back();
    menu.choose(1);
    expect(menu.content().items).toEqual(['Leave it out', 'Back']);
    expect(menu.choose(0)).toEqual({ kind: 'takeBoost', id: undefined });
  });

  it('in the playground everything is yours; a co-op lobby has no Try it, which would leave the room', () => {
    const menu = garage({ everything: true });
    expect(pick(menu, 'primary', 'Railgun').kind).toBe('fit');
    const lobby = garage({ canTry: false });
    pick(lobby, 'primary', 'Railgun');
    expect(lobby.content().items.at(-1)).toBe('Back');
    expect(lobby.content().items).not.toContain('Try it');
  });

  it('Esc goes back a step at a time, onto what you came from', () => {
    const menu = garage();
    menu.show('smoke-launcher', 'utility');
    expect(menu.depth).toBe(2);
    expect(menu.content().details?.[0]?.title).toBe('Smoke launcher');
    const at = menu.returnTo ?? -1;
    expect(menu.back()).toEqual({ kind: 'none' });
    expect(cardsOf(menu)[at]?.label).toBe('Smoke launcher');
    expect(menu.returnTo).toBe(2); // the utility card
    menu.back();
    expect(menu.depth).toBe(0);
    expect(menu.back()).toEqual({ kind: 'leave' });
  });

  it('wears a paint of yours at once, and buys another from its page, seen on your vehicle', () => {
    const menu = garage({
      driving: 'tank',
      unlocks: { stars: 4, bought: [], liveries: ['paint-navy'] },
      livery: { decal: 'decal-star' },
    });
    expect(pick(menu, 'paint', 'Navy')).toEqual({ kind: 'wear', id: 'paint-navy' });
    expect(card(menu, 'Olive drab')).toMatchObject({ note: 'Equipped' });
    expect(card(menu, 'Navy')).toMatchObject({
      note: 'Owned',
      picture: 'Player tank + paint-navy + decal-star',
    });
    expect(card(menu, 'Desert pink')).toMatchObject({ state: 'short' });
    expect(pick(menu, 'paint', 'Slate')).toEqual({ kind: 'none' });
    expect(menu.content().items).toEqual(['Buy and paint · 3 ★', 'Back']);
    expect(menu.choose(0)).toEqual({ kind: 'buyLivery', id: 'paint-slate' });
  });

  it('shows a decal by itself on its card and on your vehicle beside it', () => {
    const menu = garage({ driving: 'tank', livery: { paint: 'paint-navy' } });
    tabTo(menu, 'decal');
    expect(card(menu, 'Star')?.picture).toBe('drawing of decal-star');
    expect(menu.content().details?.[1]?.picture).toBe('Player tank + paint-navy + decal-star');
  });
});
