import type { CardDef, CardEffect, GrowingShare } from '../modes/CardDef';
import { GUN_SQUAD, HEAVY, LIGHT, MEDIUM, RIFLE_SQUAD, ROCKET_TEAM, SCOUT_CAR } from './enemies';

/**
 * What a boost does for its one match (boosts plan B1): a card played on the
 * run's first tick (an ally, or a buff on your tank, at a fixed size), the
 * head start, or more stars.
 */
export type BoostEffect =
  | { readonly kind: 'card'; readonly card: CardDef }
  /** Waves: start at `wave`, its allies with it, the waves before uncounted; the campaign: a card before the first room. */
  | { readonly kind: 'headStart'; readonly wave: number }
  /** The run's stars times this (the app counts it, B5). */
  | { readonly kind: 'stars'; readonly factor: number };

/** A boost: bought with stars, one taken into a match and spent as it starts (boosts plan). */
export interface BoostDef {
  /** Stable, for the save, the wire (co-op) and tests. */
  readonly id: string;
  readonly name: string;
  /** The garage's line on it. */
  readonly text: string;
  /** In stars. */
  readonly price: number;
  readonly effect: BoostEffect;
}

/** How many of each boost one Mac may hold (B2): a stockpile would make every run easy. */
export const BOOST_CAP = 3;

/** A share that stays as it is: a boost lasts one match, so nothing grows. */
const fixed = (share: number): GrowingShare => ({ share, perRoom: 0, most: share });

function card(id: string, name: string, text: string, price: number, effect: CardEffect): BoostDef {
  return { id, name, text, price, effect: { kind: 'card', card: { id, name, text, effect } } };
}

/**
 * The boosts, cheapest first within each kind (prices: Brendan, "more
 * expensive store", about twice the first draft's; tune after playing).
 */
export const BOOSTS: readonly BoostDef[] = [
  card('boost-rifles', 'Rifle squad', 'A rifle squad joins you for the match', 6, {
    kind: 'squad',
    unit: RIFLE_SQUAD,
  }),
  card('boost-guns', 'Machine-gun squad', 'A machine-gun squad joins you for the match', 8, {
    kind: 'squad',
    unit: GUN_SQUAD,
  }),
  card('boost-rockets', 'Rocket team', 'A rocket team joins you for the match', 8, {
    kind: 'squad',
    unit: ROCKET_TEAM,
  }),
  card(
    'boost-humvee',
    'Humvee',
    'An allied Humvee joins you for the match: quick, thin, a machine gun',
    10,
    {
      kind: 'squad',
      unit: SCOUT_CAR,
    },
  ),
  card('boost-light-tank', 'Light tank', 'An allied light tank joins you for the match', 12, {
    kind: 'squad',
    unit: LIGHT,
  }),
  card('boost-medium-tank', 'Medium tank', 'An allied medium tank joins you for the match', 16, {
    kind: 'squad',
    unit: MEDIUM,
  }),
  card('boost-heavy-tank', 'Heavy tank', 'An allied heavy tank joins you for the match', 20, {
    kind: 'squad',
    unit: HEAVY,
  }),
  card('boost-coolant', 'Coolant', 'Your guns shed heat 30% faster this match', 6, {
    kind: 'cooling',
    ...fixed(0.3),
  }),
  card('boost-charges', 'Extra charges', 'Two more charges for your deployable this match', 6, {
    kind: 'charges',
    extra: 2,
  }),
  card('boost-armor', 'Thicker armor', '20% more armor this match', 8, {
    kind: 'armor',
    ...fixed(0.2),
  }),
  card('boost-ally-armor', 'Allied plating', 'Every ally 25% more armor this match', 8, {
    kind: 'allyArmor',
    ...fixed(0.25),
  }),
  card('boost-reload', 'Quick loader', 'Your weapons reload 15% faster this match', 10, {
    kind: 'reload',
    ...fixed(0.15),
  }),
  {
    id: 'boost-head-start',
    name: 'Head start',
    text: 'Waves: start at wave 6 with its allies (waves 1–5 earn no stars). Campaign: a card before the first room',
    price: 12,
    effect: { kind: 'headStart', wave: 6 },
  },
  {
    id: 'boost-stars',
    name: 'Star booster',
    text: 'Twice the stars this match earns',
    price: 10,
    effect: { kind: 'stars', factor: 2 },
  },
];

/** A boost by id; undefined for one no longer sold. */
export function boostById(id: string): BoostDef | undefined {
  return BOOSTS.find((boost) => boost.id === id);
}
