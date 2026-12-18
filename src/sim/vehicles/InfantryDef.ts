import type { WeaponDef } from '../combat/WeaponDef';

/**
 * Makes a vehicle def a soldier on foot (infantry plan). Everything else
 * (walking, guns, spawning, damage) is the vehicle's own. Vehicles drive
 * through soldiers, either side's, killing those they catch (`runOver.ts`), and shells pass through them. Their own side's shots hit
 * them like anyone's.
 */
export interface InfantryDef {
  /** What the figure carries. Cosmetic: the sim never reads it. */
  readonly kit: SoldierKit;
  /** Seconds face down after jumping clear of a vehicle: no moving, no firing. */
  readonly pinSeconds: number;
  /** Seconds face down after a blast lands this many u beyond its own radius, or closer. */
  readonly nearMiss: { readonly pinSeconds: number; readonly margin: number };
  /** Carries fuel: shot down, it goes up, and catches whoever is near, friends included. */
  readonly fuel?: {
    readonly splash: NonNullable<WeaponDef['splash']>;
    readonly burn: NonNullable<WeaponDef['burn']>;
  };
  /**
   * How he gets clear of a vehicle: a leap at `speed` u/s, slowing by
   * `deceleration` u/s². From one that would run him over he leaps `warning`
   * seconds ahead, with this `chance`; otherwise it catches him.
   */
  readonly dive: {
    readonly speed: number;
    readonly deceleration: number;
    readonly warning: number;
    readonly chance: number;
    /** Fire landing within `notice` u of him, he leaps from too, and is up again after `seconds`. */
    readonly fromFire: { readonly notice: number; readonly seconds: number };
  };
  /**
   * Shooting on the run (P2c): faster than `above` u/s, his gun's spread is
   * `times` as wide. Stopping to aim matters, for you on foot too.
   */
  readonly movingSpread?: { readonly above: number; readonly times: number };
}

/** What he carries; `sergeant`: a submachine gun and hand grenades (P3). */
export type SoldierKit = 'rifle' | 'sergeant' | 'machine-gun' | 'rocket' | 'flamer';
