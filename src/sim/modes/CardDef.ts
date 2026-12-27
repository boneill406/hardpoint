import type { WeaponDef } from '../combat/WeaponDef';
import type { EnemyDef } from './WaveDef';

/**
 * A share that grows with the run (Brendan: cards "proportionate to your
 * progress"): `share` after the first room held, `perRoom` more for each
 * room after, never past `most`.
 */
export interface GrowingShare {
  readonly share: number;
  readonly perRoom: number;
  readonly most: number;
}

/**
 * What a campaign card does (plan D7). Shares are fractions (0.2: 20%).
 * Effects on your tank last the run and carry over to a tank you come back in.
 */
export type CardEffect =
  /** More max armor, the same share of it missing. */
  | ({ readonly kind: 'armor' } & GrowingShare)
  /** Every weapon's reload this much shorter. */
  | ({ readonly kind: 'reload' } & GrowingShare)
  /** Guns that heat up cool this much faster. */
  | ({ readonly kind: 'cooling' } & GrowingShare)
  /** A weapon for the run on one hardpoint, in place of what is there. */
  | { readonly kind: 'weapon'; readonly hardpoint: string; readonly weapon: WeaponDef }
  /** More charges for the deployable you carry. */
  | { readonly kind: 'charges'; readonly extra: number }
  /** An allied unit joins now, beyond what the room's tier would bring. */
  | { readonly kind: 'squad'; readonly unit: EnemyDef }
  /** Every ally, now and later, this much more armor. */
  | ({ readonly kind: 'allyArmor' } & GrowingShare);

export interface CardDef {
  /** Stable, for the wire (co-op) and tests. */
  readonly id: string;
  readonly name: string;
  /** One line on what it does; `{n}` stands for its share as a percent, as it is now. */
  readonly text: string;
  readonly effect: CardEffect;
  /** Offered only once this many rooms are held (stronger cards come later); 1 if left out. */
  readonly fromRoom?: number;
}
