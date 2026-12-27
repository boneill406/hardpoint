import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/sim/core/Rng';
import { CARDS } from '../../../src/sim/defs/cards';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { AUTOCANNON, FLAMETHROWER, LIGHT_CANNON, MINE_LAYER } from '../../../src/sim/defs/weapons';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import {
  boonedTank,
  boonedWeapon,
  cardApplies,
  cardAt,
  drawCards,
  NO_BOONS,
  offeredBy,
  shareAt,
  withCard,
} from '../../../src/sim/modes/boons';
import type { CardDef } from '../../../src/sim/modes/CardDef';
import { fitsHardpoint, withstandsRecoil } from '../../../src/sim/vehicles/hardpointSize';

const card = (id: string): CardDef => {
  const found = CARDS.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`no card ${id}`);
  }
  return found;
};

/** The player's tank with the autocannon picked (or won) for its main gun. */
const withAutocannon = { ...PLAYER_TANK, loadout: { ...PLAYER_TANK.loadout, main: AUTOCANNON } };

/** A weapon's reload: a cannon's seconds between shots, or a magazine's reload once empty. */
const reloadOf = (weapon: WeaponDef): number => {
  for (const limiter of weapon.limiters) {
    if (limiter.kind === 'reload') {
      return limiter.seconds;
    }
    if (limiter.kind === 'magazine') {
      return limiter.reloadSeconds;
    }
  }
  return 0;
};

describe('boons', () => {
  it('leaves the tank exactly as it is with no cards', () => {
    expect(boonedTank(PLAYER_TANK, NO_BOONS)).toBe(PLAYER_TANK);
  });

  it('adds armor, quickens reloads and cools guns, card upon card', () => {
    const armor = cardAt(card('armor'), 1).effect;
    const reload = cardAt(card('reload'), 1).effect;
    const boons = withCard(withCard(withCard(NO_BOONS, armor), armor), reload);
    const tank = boonedTank(PLAYER_TANK, boons);
    expect(tank.health).toBeCloseTo(PLAYER_TANK.health * 1.1 * 1.1);
    const main = tank.loadout.main;
    expect(main?.name).toBe(LIGHT_CANNON.name);
    expect(reloadOf(main ?? LIGHT_CANNON)).toBeLessThan(reloadOf(LIGHT_CANNON));
  });

  it('tunes whatever the player carries: a charge more on their deployable, a faster reload on their gun', () => {
    const boons = withCard(
      withCard(NO_BOONS, card('charges').effect),
      cardAt(card('reload'), 1).effect,
    );
    const tank = boonedTank(withAutocannon, boons);
    expect(tank.loadout.main?.name).toBe(AUTOCANNON.name);
    expect(reloadOf(tank.loadout.main ?? AUTOCANNON)).toBeLessThan(reloadOf(AUTOCANNON));
    expect(boonedWeapon(AUTOCANNON, NO_BOONS)).toBe(AUTOCANNON);
    const stock = (weapon: typeof MINE_LAYER | undefined): number =>
      weapon?.limiters.flatMap((limiter) =>
        limiter.kind === 'stock' ? [limiter.charges] : [],
      )[0] ?? 0;
    expect(stock(tank.loadout.rear)).toBe(stock(MINE_LAYER) + 1);
  });

  it('grows a share with each room held, up to its most, and writes it on the card', () => {
    const armor = card('armor');
    if (!('perRoom' in armor.effect)) {
      throw new Error('armor grows');
    }
    expect(shareAt(armor.effect, 1)).toBeCloseTo(0.1);
    expect(shareAt(armor.effect, 3)).toBeCloseTo(0.15);
    expect(shareAt(armor.effect, 40)).toBeCloseTo(0.3);
    expect(cardAt(armor, 3).text).toBe('+15% max armor');
    const fixed = cardAt(armor, 3).effect;
    expect('share' in fixed && fixed.share).toBeCloseTo(0.15);
  });

  it('keeps the bigger cards for later rooms', () => {
    expect(offeredBy(card('armor'), 1)).toBe(true);
    expect(offeredBy(card('heavy-cannon'), 1)).toBe(false);
    expect(offeredBy(card('heavy-cannon'), 5)).toBe(true);
    const early = CARDS.filter((candidate) => offeredBy(candidate, 1)).length;
    const late = CARDS.filter((candidate) => offeredBy(candidate, 9)).length;
    expect(late).toBeGreaterThan(early);
  });

  it('offers no weapon you already carry, and only ones your tank can carry', () => {
    expect(cardApplies(card('autocannon'), PLAYER_TANK)).toBe(true);
    expect(cardApplies(card('autocannon'), withAutocannon)).toBe(false);
    for (const candidate of CARDS) {
      const { effect } = candidate;
      if (effect.kind === 'weapon') {
        const hardpoint = PLAYER_TANK.hardpoints.find((h) => h.id === effect.hardpoint);
        expect(hardpoint, candidate.id).toBeDefined();
        expect(hardpoint && fitsHardpoint(effect.weapon, hardpoint), candidate.id).toBe(true);
        expect(withstandsRecoil(effect.weapon, PLAYER_TANK), candidate.id).toBe(true);
      }
    }
  });

  it('offers a faster reload only for a gun that reloads, and cooling only for one that heats', () => {
    const noReload = { ...PLAYER_TANK, loadout: { main: FLAMETHROWER, rear: MINE_LAYER } };
    expect(cardApplies(card('reload'), PLAYER_TANK)).toBe(true);
    expect(cardApplies(card('reload'), noReload)).toBe(false);
    expect(cardApplies(card('cooling'), noReload)).toBe(true);
    const noHeat = { ...PLAYER_TANK, loadout: { main: LIGHT_CANNON } };
    expect(cardApplies(card('cooling'), noHeat)).toBe(false);
    expect(cardApplies(card('charges'), noHeat)).toBe(false);
  });

  it('draws different cards that apply, the same for the same seed', () => {
    const applies = (candidate: CardDef): boolean => candidate.effect.kind !== 'squad';
    const first = drawCards(new Rng(4), CARDS, 3, applies);
    expect(new Set(first.map((c) => c.id)).size).toBe(3);
    expect(first.every(applies)).toBe(true);
    expect(drawCards(new Rng(4), CARDS, 3, applies)).toEqual(first);
    expect(drawCards(new Rng(4), CARDS.slice(0, 2), 3, () => true)).toHaveLength(2);
  });
});
