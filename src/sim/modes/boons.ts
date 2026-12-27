import type { WeaponDef } from '../combat/WeaponDef';
import { reloads, tuneWeapon } from '../combat/tuneWeapon';
import type { Rng } from '../core/Rng';
import { fitsHardpoint, withstandsRecoil } from '../vehicles/hardpointSize';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { CardDef, CardEffect, GrowingShare } from './CardDef';

/** What one player's cards have done to their tank so far this run (plan D7). */
export interface Boons {
  /** × max armor. */
  readonly armor: number;
  /** × every reload. */
  readonly reload: number;
  /** × how fast heat goes. */
  readonly cooling: number;
  /** Added to a deployable's charges. */
  readonly charges: number;
}

export const NO_BOONS: Boons = { armor: 1, reload: 1, cooling: 1, charges: 0 };

/**
 * The boons after one more card. Weapon cards change what the player
 * carries, not its numbers (`Team` keeps their weapons), and cards that act on
 * allies leave the boons as they are.
 */
export function withCard(boons: Boons, effect: CardEffect): Boons {
  switch (effect.kind) {
    case 'armor':
      return { ...boons, armor: boons.armor * (1 + effect.share) };
    case 'reload':
      return { ...boons, reload: boons.reload * (1 - effect.share) };
    case 'cooling':
      return { ...boons, cooling: boons.cooling * (1 + effect.share) };
    case 'charges':
      return { ...boons, charges: boons.charges + effect.extra };
    case 'weapon':
    case 'squad':
    case 'allyArmor':
      return boons;
  }
}

/** `weapon` with a player's boons in its numbers; the very same def when they change none. */
export function boonedWeapon(weapon: WeaponDef, boons: Boons): WeaponDef {
  if (boons.reload === 1 && boons.cooling === 1 && boons.charges === 0) {
    return weapon;
  }
  return tuneWeapon(weapon, {
    reload: boons.reload,
    heat: { cooling: boons.cooling },
    addCharges: boons.charges,
  });
}

/**
 * The tank a player with `boons` drives: `armed` (their vehicle with the
 * weapons they carry) with its armor and its weapons' numbers changed.
 */
export function boonedTank(armed: VehicleDef, boons: Boons): VehicleDef {
  if (boons === NO_BOONS) {
    return armed; // the very same def: wave runs and refits by identity see no change
  }
  const loadout = Object.fromEntries(
    Object.entries(armed.loadout).map(([hardpoint, weapon]) => [
      hardpoint,
      boonedWeapon(weapon, boons),
    ]),
  );
  return { ...armed, health: armed.health * boons.armor, loadout };
}

/**
 * Whether `card` would do something for a player driving `tank` (the weapons
 * they carry now, picked or won, with their boons in them): a weapon must fit
 * its hardpoint and not be the one there; more charges need a deployable that
 * has them; cooling, a gun that heats; a faster reload, a gun that reloads.
 */
export function cardApplies(card: CardDef, tank: VehicleDef): boolean {
  const { effect } = card;
  const weapons = Object.values(tank.loadout);
  switch (effect.kind) {
    case 'weapon': {
      const hardpoint = tank.hardpoints.find((candidate) => candidate.id === effect.hardpoint);
      const now = tank.loadout[effect.hardpoint];
      return (
        hardpoint !== undefined &&
        now?.name !== effect.weapon.name &&
        fitsHardpoint(effect.weapon, hardpoint) &&
        withstandsRecoil(effect.weapon, tank)
      );
    }
    case 'charges':
      return weapons.some((weapon) => weapon.limiters.some((limiter) => limiter.kind === 'stock'));
    case 'cooling':
      return weapons.some((weapon) => weapon.limiters.some((limiter) => limiter.kind === 'heat'));
    case 'reload':
      return weapons.some(reloads);
    case 'armor':
    case 'squad':
    case 'allyArmor':
      return true;
  }
}

/** A growing share after `held` rooms held. */
export function shareAt(growing: GrowingShare, held: number): number {
  return Math.min(growing.most, growing.share + growing.perRoom * Math.max(0, held - 1));
}

/**
 * `card` as it is offered after `held` rooms held: a growing share fixed at
 * its size now (so playing it later gives what it said), its text filled in.
 */
export function cardAt(card: CardDef, held: number): CardDef {
  const { effect } = card;
  if (!('perRoom' in effect)) {
    return card;
  }
  const share = shareAt(effect, held);
  return {
    ...card,
    text: card.text.replace('{n}', String(Math.round(share * 100))),
    effect: { ...effect, share, perRoom: 0, most: share },
  };
}

/** Whether `card` may be offered once `held` rooms are held. */
export function offeredBy(card: CardDef, held: number): boolean {
  return held >= (card.fromRoom ?? 1);
}

/** `count` different cards from `cards` that apply, drawn with the sim's `Rng` (so co-op peers agree). */
export function drawCards(
  rng: Rng,
  cards: readonly CardDef[],
  count: number,
  applies: (card: CardDef) => boolean,
): CardDef[] {
  const pool = cards.filter(applies);
  const drawn: CardDef[] = [];
  while (drawn.length < count && pool.length > 0) {
    const [card] = pool.splice(rng.int(0, pool.length - 1), 1);
    if (card !== undefined) {
      drawn.push(card);
    }
  }
  return drawn;
}
