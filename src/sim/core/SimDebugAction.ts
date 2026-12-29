import type { Livery } from '../vehicles/VehicleDef';
import type { WeaponDef } from '../combat/WeaponDef';
import type { EnemyDef } from '../modes/WaveDef';
import type { PlayerId } from '../vehicles/VehicleCommand';
import type { EntityId } from './Entity';
import type { Vec2 } from './Vec2';

/**
 * A debug change to the game, passed to `Simulation.tick` with the tick's
 * commands so it still happens inside a tick (CLAUDE.md rule 3) and would
 * replay with them. Walker spike: the weapon picker's refit. The rest are the
 * playtest panel's (`ui/TestPanel`), carried out by the `TestBench`.
 */
export type SimDebugAction =
  | RefitAction
  /** Your vehicles take every hit but stop at 1 health, from now until turned off. */
  | { readonly kind: 'invincible'; readonly on: boolean }
  /** Your vehicles back to full health. */
  | { readonly kind: 'refill' }
  /** An enemy (a tank, or a whole squad) in open ground nearest `at`, facing `facing`. */
  | {
      readonly kind: 'spawn';
      readonly enemy: EnemyDef;
      readonly at: Vec2;
      readonly facing: Vec2;
    }
  /** An enemy brought in through a free gate, its warning first, as in a wave. */
  | { readonly kind: 'spawnAtGate'; readonly enemy: EnemyDef }
  /** Every enemy destroyed, wrecks and all. */
  | { readonly kind: 'killEnemies' }
  /** The arena's cover put back as the run began; wrecks and barricades cleared. */
  | { readonly kind: 'resetCover' }
  /** A wave run stops its clock: no new enemies, no countdowns, until released. */
  | { readonly kind: 'holdWaves'; readonly on: boolean }
  /** A wave run's current wave cleared at once (its enemies destroyed), or its countdown ended. */
  | { readonly kind: 'skipWave' }
  /**
   * The players' choice at an endless run's checkpoint: keep going, or end
   * the run a victory. Not a debug action, but a choice made outside a tick,
   * so it rides the same way in (T-263).
   */
  | { readonly kind: 'checkpoint'; readonly keepGoing: boolean }
  /** A player's card, picked after a campaign room is held: a choice outside a tick, as above. */
  | { readonly kind: 'pickCard'; readonly player: PlayerId; readonly card: string }
  /**
   * The weapons a player has unlocked on their own machine (ids in `WEAPONS`),
   * sent on a run's first tick: the campaign offers them only those weapon
   * cards. A tick action, so in co-op both machines learn both players'.
   */
  | { readonly kind: 'unlocks'; readonly player: PlayerId; readonly weapons: readonly string[] }
  /**
   * The boost a player takes into the match (boosts plan B3, id in `BOOSTS`),
   * sent on a run's first tick, after their unlocks: the mode plays it.
   */
  | { readonly kind: 'boost'; readonly player: PlayerId; readonly boost: string }
  /**
   * Co-op: the vehicle a player brings (id in `PLAYER_VEHICLES`) and its
   * weapons by hardpoint (ids in `WEAPONS`), first on a run's first tick: both
   * machines start the run with a tank each, and swap in what each player drives.
   */
  | {
      readonly kind: 'drive';
      readonly player: PlayerId;
      readonly vehicle: string;
      readonly weapons: Readonly<Record<string, string>>;
      /** Its paint and decal, so the other machine draws them. */
      readonly livery?: Livery;
    };

/** A weapon swapped onto a hardpoint (the walker spike's weapon picker, a soldier's kit). */
export interface RefitAction {
  readonly kind: 'refit';
  readonly vehicle: EntityId;
  readonly hardpoint: string;
  readonly weapon: WeaponDef;
}
