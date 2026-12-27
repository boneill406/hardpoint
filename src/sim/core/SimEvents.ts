import type { WeaponDef } from '../combat/WeaponDef';
import type { HitZone } from '../combat/ArmorDef';
import type { WreckDeath } from '../arena/Prop';
import type { WeaponSlot } from '../vehicles/VehicleDef';
import type { RunOutcome } from '../modes/GameMode';
import type { EntityId } from './Entity';
import type { Vec2 } from './Vec2';

/**
 * Every event the simulation emits, keyed by name, with its payload type.
 * `EventBus<SimEvents>` uses this map so `emit` and `on` are checked at compile
 * time: a misspelt event name or a wrong payload field fails typecheck.
 *
 * Gameplay events (`ShotFired`, `Hit`, `WaveStarted`, ...) are added by the
 * milestones that introduce them (M3+).
 */
export interface SimEvents {
  /** An entity was added to the world this tick. */
  EntitySpawned: { readonly id: EntityId };
  /** An entity was removed from the world at the end of this tick. */
  EntityDestroyed: { readonly id: EntityId };
  /** A debug refit swapped a vehicle's weapon (walker spike weapon picker): views and HUD rebuild. */
  VehicleRefitted: {
    readonly vehicle: EntityId;
    readonly hardpoint: string;
    readonly weapon: string;
  };
  /**
   * Two vehicles started touching this tick (once per impact, not every tick
   * they keep pushing). `impulse` (mass × u/s) is how hard; drives the clash
   * juice in M6 (GDD §8).
   */
  VehiclesCollided: { readonly a: EntityId; readonly b: EntityId; readonly impulse: number };
  /** A weapon fired this tick (muzzle flash, sound, recoil in M6; projectiles in M3-3). */
  ShotFired: {
    readonly shooter: EntityId;
    readonly slot: WeaponSlot;
    readonly hardpoint: string;
    readonly weapon: string;
    readonly origin: Vec2;
    readonly heading: number;
    /**
     * A continuous weapon (the flamethrower) fires every tick: the ticks of one
     * trigger hold share this number, so stats can count it as one shot.
     */
    readonly burst?: number;
    /**
     * A cone weapon: how far (u) its flame gets along the line of fire before
     * cover (a wall, pillar or crate) stops it, at most its range; tanks don't
     * stop it. A beam (the laser): how far it got before the first thing it
     * met, tanks included. The render layer stops the effect there.
     */
    readonly reach?: number;
  };
  /**
   * A projectile struck something and stopped. `target` is the vehicle or prop
   * hit, or undefined for a wall. Impact sparks and sounds hang off this (M6);
   * damage is `Hit` (M3-4).
   */
  ProjectileImpact: {
    readonly projectile: EntityId;
    readonly weapon: string;
    /** The projectile's look (shell / tracer / missile), so effects can scale with it. */
    readonly look: WeaponDef['projectile']['look'];
    readonly target: EntityId | undefined;
    /** A gun barrel (damaged by the armor's `barrel` multiplier since M4-5) or the `body`. */
    readonly part: 'body' | 'barrel';
    readonly point: Vec2;
    readonly normal: Vec2;
  };
  /**
   * A shot damaged a vehicle (M3-4): emitted after its `ProjectileImpact`.
   * Hit flashes, the HUD and the `?hp=on` overlay hang off this. A hit that
   * destroys the target also removes it (`EntityDestroyed` at the end of the tick).
   */
  Hit: {
    readonly target: EntityId;
    /** Who fired; friendly fire counts (GDD §5). */
    readonly attacker: EntityId;
    readonly weapon: string;
    /** The hull face, or `barrel` (M4-5). */
    readonly face: HitZone;
    /** Health removed, after the armor multiplier. */
    readonly damage: number;
    readonly healthLeft: number;
    readonly destroyed: boolean;
    readonly point: Vec2;
    /** The shot that did it: a missile's direct hit and its splash share one (walker spike). */
    readonly projectile?: EntityId;
    /** Splash damage from a blast rather than the shot itself (walker spike). */
    readonly splash?: boolean;
    /**
     * Damage that arrives every tick (a flame, or burning): effects and damage
     * numbers shouldn't treat each as a separate hit.
     */
    readonly continuous?: boolean;
    /** A flame's hit: which burst (one trigger hold) it came from, as on `ShotFired`. */
    readonly burst?: number;
    /**
     * Fire that is no weapon's shot: afterburn from being set alight, or a
     * napalm patch (`Hazard`) under the tank. Counts for kills only.
     */
    readonly burning?: boolean;
  };
  /**
   * An EMP went off (walker spike). `struck`: every tank and mine it knocked
   * out (bolts jump to each). The tanks follow as `VehicleDisabled`.
   */
  EmpBurst: {
    readonly point: Vec2;
    readonly radius: number;
    readonly attacker: EntityId;
    readonly struck: readonly EntityId[];
  };
  /** A smoke launcher popped a screen (walker spike), centered at `point`. */
  SmokePopped: { readonly point: Vec2; readonly radius: number; readonly owner: EntityId };
  /**
   * A deployable couldn't be placed (walker spike: no room behind the tank
   * for its sentry, or ahead of it for its barricade), so it didn't fire and
   * nothing was spent. Once per press.
   */
  DeployBlocked: { readonly vehicle: EntityId; readonly weapon: string };
  /** A sentry was set down (walker spike) by `owner`, at `point`. */
  SentryDeployed: {
    readonly sentry: EntityId;
    readonly owner: EntityId;
    readonly point: Vec2;
    /** The deployer that placed it (its def name), so stats can credit it. */
    readonly weapon: string;
  };
  /** A barricade was stood up (walker spike) by `owner`, centered at `point`, square to `heading`. */
  BarricadeDeployed: {
    readonly barricade: EntityId;
    readonly owner: EntityId;
    readonly point: Vec2;
    readonly heading: number;
  };
  /**
   * A shot struck a barricade (walker spike) or a wreck (wrecks plan W1):
   * `damage` came off its health (no armor faces). `destroyed`: it is removed
   * at the end of the tick.
   */
  BarricadeHit: {
    readonly barricade: EntityId;
    readonly attacker: EntityId;
    readonly weapon: string;
    readonly damage: number;
    readonly healthLeft: number;
    readonly destroyed: boolean;
    readonly point: Vec2;
    /** A beam's tick, not a single shot. */
    readonly continuous?: boolean;
  };
  /**
   * A destroyed tank or Humvee left a wreck (wrecks plan W1), the same tick
   * its `EntityDestroyed` comes: the `wreck` prop stands on its footprint.
   */
  WreckLeft: {
    readonly wreck: EntityId;
    readonly vehicle: EntityId;
    readonly point: Vec2;
    readonly heading: number;
    /** The killing hit (wrecks plan W3): how hard it died, so how big its explosion is. */
    readonly death: WreckDeath;
  };
  /** A wreck was taken away (too many, a gate's way, a respawn spot). `EntityDestroyed` follows. */
  WreckBurntOut: { readonly wreck: EntityId; readonly point: Vec2 };
  /** A barricade was taken down because its owner stood up another (walker spike). `EntityDestroyed` follows. */
  BarricadeLowered: { readonly barricade: EntityId; readonly point: Vec2 };
  /**
   * A vehicle ran out of time and shut down (walker spike: a sentry's
   * lifetime, or an old sentry replaced): removed without a `Hit`, so no
   * explosion. `EntityDestroyed` follows.
   */
  VehicleExpired: { readonly vehicle: EntityId; readonly point: Vec2 };
  /** An EMP knocked out a tank's weapons and turret for `seconds` (walker spike). */
  VehicleDisabled: { readonly vehicle: EntityId; readonly seconds: number };
  /** A mine went off (walker spike): its blast follows as `Explosion` and splash `Hit`s. */
  MineDetonated: { readonly mine: EntityId; readonly point: Vec2 };
  /** A hitscan shot (the railgun) ended: its line, from the muzzle to where it stopped, for the beam. */
  BeamFired: {
    readonly shooter: EntityId;
    readonly weapon: string;
    readonly from: Vec2;
    readonly to: Vec2;
  };
  /**
   * A splash weapon's shot went off (walker spike missiles): on impact or at
   * the end of its flight. Any splash damage follows as `Hit`s with `splash`.
   */
  Explosion: {
    readonly point: Vec2;
    readonly radius: number;
    readonly weapon: string;
    readonly attacker: EntityId;
  };
  /**
   * A weapon began its windup (M4-5): it will fire in `seconds` unless the
   * trigger is released. Drives the enemy fire telegraph (hazard sign).
   */
  ShotTelegraphed: {
    readonly shooter: EntityId;
    readonly hardpoint: string;
    readonly weapon: string;
    readonly seconds: number;
  };
  /** A windup ended without a shot (trigger released, e.g. sight lost): hide the telegraph. */
  TelegraphCancelled: { readonly shooter: EntityId; readonly hardpoint: string };
  /** A wave began: its banner shows now (M5). `enemies` is the wave's total. */
  WaveStarted: { readonly wave: number; readonly waves: number; readonly enemies: number };
  /**
   * `count` tanks will come out of `gate` in `seconds` (M5-2): the gate glows.
   * Emitted again for another gate if this one is blocked when they're due.
   */
  GateWarning: { readonly gate: string; readonly count: number; readonly seconds: number };
  /**
   * The breather began and the player's tank was repaired (M5-3): `amount` is
   * what was actually added (0 at full armor), `seconds` the countdown.
   */
  BreatherStarted: {
    readonly wave: number;
    readonly seconds: number;
    readonly repaired: number;
    readonly healthNow: number;
    /** Whose tank was repaired (one event each in co-op); absent in rooms mode. */
    readonly vehicle?: EntityId;
  };
  /** Every enemy of the wave has been destroyed. */
  WaveCleared: { readonly wave: number };
  /** An endless run's checkpoint: armor full, weapons fresh, waiting for the players to keep going or end it. */
  CheckpointReached: { readonly wave: number };
  /** The run is over: the player was destroyed, or the last wave was cleared. */
  RunEnded: { readonly outcome: RunOutcome; readonly wave: number };
}
