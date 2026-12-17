import type { WeaponDef } from '../combat/WeaponDef';

/**
 * Makes a vehicle def a soldier on foot (infantry plan). Everything else
 * (walking, guns, spawning, damage) is the vehicle's own. Vehicles drive
 * through soldiers and shells pass through them. Their own side's shots hit
 * them like anyone's.
 */
export interface InfantryDef {
  /** What the figure carries. Cosmetic: the sim never reads it. */
  readonly kit: SoldierKit;
  /** Seconds face down after an enemy vehicle drives over him: no moving, no firing. */
  readonly pinSeconds: number;
  /** Seconds face down after a blast lands this many u beyond its own radius, or closer. */
  readonly nearMiss: { readonly pinSeconds: number; readonly margin: number };
  /** Carries fuel: shot down, it goes up, and catches whoever is near, friends included. */
  readonly fuel?: {
    readonly splash: NonNullable<WeaponDef['splash']>;
    readonly burn: NonNullable<WeaponDef['burn']>;
  };
  /** How he gets out from under a vehicle: a leap at `speed` u/s, slowing by `deceleration` u/s². */
  readonly dive: { readonly speed: number; readonly deceleration: number };
}

export type SoldierKit = 'rifle' | 'machine-gun' | 'rocket' | 'flamer';
