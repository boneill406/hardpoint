import type { FirePatchDef } from '../hazards/FirePatch';
import type { MineDef } from '../hazards/Mine';
import type { SmokeDef } from '../hazards/Smoke';
import type { BurnDef } from '../vehicles/Burning';
import type { SentryAiDef } from '../ai/SentryAiDef';
import type { HardpointSize, RecoilLevel, VehicleDef } from '../vehicles/VehicleDef';
/**
 * A weapon as plain data (CLAUDE.md rule 8), in designer terms: seconds,
 * rounds, rates. Per-shot numbers are derived from these by the limiters.
 * Values live in `src/sim/defs/weapons.ts` (GDD §4, M3 plan).
 */
export interface WeaponDef {
  readonly name: string;
  /** Fits hardpoints of this size or bigger (M3 plan D14; P36). */
  readonly size: HardpointSize;
  /** How hard it kicks (P42): a vehicle only carries guns within its `maxRecoil`. */
  readonly recoil: RecoilLevel;
  readonly barrel: BarrelDef;
  /**
   * Muzzle offsets across the barrel's end (u, to the right). One for a single
   * barrel; a twin gun lists two and alternates between them shot by shot.
   */
  readonly muzzles: readonly { readonly right: number }[];
  /** Base damage per hit, before the target's armor multiplier. */
  readonly damage: number;
  readonly projectile: {
    /** u/s */
    readonly speed: number;
    /** Collision radius of the swept shot (u). */
    readonly radius: number;
    /** Seconds before an unobstructed shot disappears (whole ticks). */
    readonly lifetime: number;
    /** How the render layer draws it: a heavy shell, a bright tracer streak, a missile, or a grenade. */
    readonly look:
      | 'shell'
      | 'tracer'
      | 'missile'
      | 'grenade'
      | 'slug'
      | 'rail'
      | 'flame'
      | 'fuel'
      | 'laser'
      | 'plasma'
      | 'mine'
      | 'emp'
      | 'smoke'
      | 'sentry'
      | 'barricade';
    /**
     * Hitscan (the railgun): the shot crosses its whole range (`speed` ×
     * `lifetime`, with `lifetime` one tick) in the tick it fires, so it is
     * resolved at once by the ordinary sweep. When it ends the sim reports
     * `BeamFired` (from the muzzle to where it stopped) for the beam effect.
     */
    readonly hitscan?: boolean;
    /**
     * Rockets (walker spike): leaves the muzzle at this speed (u/s) and
     * accelerates at `acceleration` (u/s²) up to `speed`. Omitted: flies at
     * `speed` from the start.
     */
    readonly launchSpeed?: number;
    readonly acceleration?: number;
    /** Seconds a rocket coasts at `launchSpeed` before its motor lights and it accelerates. */
    readonly ignition?: number;
    /**
     * Steered by its shooter (walker spike, the heavy rocket): while the
     * trigger that fired it is held, it turns toward the shooter's aim point
     * at up to `turnRate` rad/s; once let go it flies straight for good.
     */
    readonly guidance?: { readonly turnRate: number };
    /**
     * Homes on a target tank (walker spike, the swarm launcher's micro-rockets):
     * once its motor lights it turns toward the target the launcher painted at
     * up to `turnRate` rad/s; with no target, or once it is gone, it flies straight.
     * The turn rate builds from 0 over `rampSeconds` after the motor lights, so
     * rockets leave the tube straight and curve in (Brendan: not a straight line).
     */
    readonly homing?: { readonly turnRate: number; readonly rampSeconds?: number };
    /**
     * Lobbed (launchers, weapons design §10): the shot flies to the aim point,
     * clamped to `minRange`–`maxRange` u and to the arena, in `flightTime` s,
     * over any cover its arc clears (`landing.firstBlockingBox`: the arc's
     * height against `PROP_HEIGHT`); cover it can't clear stops it at the near
     * face. `apex` (u) is the arc's extra height at mid-flight. `speed` is unused.
     */
    readonly arc?: {
      /** Height (u) it leaves the tube at: where the arc starts, for clearing cover. */
      readonly launchHeight: number;
      readonly minRange: number;
      readonly maxRange: number;
      /** Seconds in the air at `minRange` (and at every range without `flightTimeAtMax`). */
      readonly flightTime: number;
      /** Seconds in the air at `maxRange`; in between it grows with range (the mortar). */
      readonly flightTimeAtMax?: number;
      readonly apex: number;
      /** Arc height at `maxRange`; in between it grows with range (the flame projector's stream). */
      readonly apexAtMax?: number;
      /**
       * Random landing error (the mortar): up to this far (u) from the aim
       * point at `maxRange`, growing from nothing with range. From the sim's `Rng`.
       */
      readonly scatterAtMax?: number;
    };
  };
  /**
   * A grenade (weapons design §10, after Halo): after landing it bounces and
   * rolls, then goes off by its splash. Released within `tapWindow` s of
   * firing: a `tapFuse` s fuse (from firing). Held longer: it goes off when
   * the trigger is let go, or at `maxFuse` s. Touching any tank sets it off at
   * once. Needs `projectile.arc` and `splash`.
   */
  readonly grenade?: {
    readonly tapWindow: number;
    readonly tapFuse: number;
    readonly maxFuse: number;
    /** On landing it keeps this fraction of its flight's ground speed, and rolls on. */
    readonly rollFraction: number;
    /** Rolling slows by this much, u/s². */
    readonly rollFriction: number;
    /** Speed kept bouncing off cover or a wall. */
    readonly bounce: number;
  };
  /**
   * Explodes on impact and at the end of its flight (walker spike): vehicles
   * within `radius` u of the blast take up to `damage`, falling off to nothing
   * at the edge, if nothing solid stands between. Not the shooter, and not a
   * vehicle this shot hit directly. Splash never breaks crates.
   */
  readonly splash?: {
    readonly radius: number;
    readonly damage: number;
  };
  /**
   * Burning fuel (walker spike, the flame projector): each lobbed droplet
   * that comes down douses every tank (the shooter's too) within
   * `douseRadius` u of where it lands with a tick of `damage` (per second)
   * and sets it burning (`burn`), and lights a fire patch there (a `Hazard`),
   * or keeps alight one of the shooter's within `mergeRadius` u. At most
   * `maxPatches` burn at once (the oldest goes out first).
   */
  /**
   * An EMP (walker spike, Brendan): where the shot goes off (it lands, or
   * hits something), every tank of another side within `radius` u (cover
   * doesn't shield it) is disabled for `seconds`: no firing, turret still
   * (`Disabled`); mines within it are knocked out for as long.
   */
  readonly emp?: {
    readonly radius: number;
    readonly seconds: number;
    /** × the disabled tank's throttle and turn meanwhile (Brendan: it slows them too). */
    readonly speedFactor: number;
  };
  /**
   * `turret`: the shot leaves from the turret pivot along the turret's heading,
   * whatever hardpoint carries the weapon (the EMP launcher on the rear
   * utility hardpoint; Brendan: throw it from the turret).
   */
  readonly launchFrom?: 'turret';
  /**
   * Deployed, not fired (walker spike, weapons design §10 Deployables: the
   * mine layer): each shot lays a mine (a `Hazard`) at the muzzle point
   * instead of launching a projectile. Hull hardpoints face along the hull, so
   * one behind the hull drops mines behind the tank.
   */
  readonly deploy?: {
    /** The mine it lays; its blast is this weapon's `splash`, credited to the layer. */
    readonly mine: MineDef;
    /** At most this many of one layer's mines lie on the field; laying another fizzles the oldest. */
    readonly maxOnField: number;
  };
  /**
   * A smoke launcher (walker spike; Brendan): each shot pops a smoke screen (a
   * `Hazard`) round the tank, centered `ahead` u along the turret, instead of
   * launching a projectile. It blocks sight, not shots.
   */
  readonly smoke?: SmokeDef;
  /**
   * A sentry deployer (walker spike; Brendan): each shot places a sentry (a
   * `Vehicle` that never moves) beside the tank instead of launching a
   * projectile. One at a time: placing another shuts the old one down.
   */
  readonly sentry?: SentryDeployDef;
  /**
   * A barricade deployer (walker spike; Brendan): each shot stands a barricade
   * (a `Prop` with health) up ahead of the tank, across its aim, instead of
   * launching a projectile. One at a time: placing another takes the old one down.
   */
  readonly barricade?: BarricadeDeployDef;
  readonly napalm?: {
    readonly douseRadius: number;
    readonly mergeRadius: number;
    readonly maxPatches: number;
    readonly patch: FirePatchDef;
  };
  /**
   * A beam (walker spike, the laser): each tick it fires, a thin line from the
   * muzzle runs until it touches something (cover, a wall, a tank or a barrel;
   * `range` is only a cap, past any arena). A tank it touches takes `damage`/s
   * × the tick × the beam's strength there (`beamIntensity`: full to
   * `falloff.fullTo` u, down to `farFraction` at `farAt`), at the struck
   * face's multiplier, like a shell.
   */
  readonly beam?: {
    readonly range: number;
    readonly falloff: {
      readonly fullTo: number;
      readonly farAt: number;
      readonly farFraction: number;
    };
  };
  /**
   * Target painting (walker spike, the swarm launcher): while the trigger is
   * held with the rack loaded, an enemy tank with any of its hull inside a
   * cone `angle` wide and `range` long along the turret's aim, in line of
   * sight, for `paintSeconds`, is painted; at most `maxTargets`. Release fires
   * the volley at them in turn (`projectile.homing`), and the paint clears.
   */
  readonly paint?: {
    readonly range: number;
    readonly angle: number;
    readonly paintSeconds: number;
    readonly maxTargets: number;
  };
  /** Full width of the random spread cone (rad); 0 = perfectly accurate. */
  readonly spread: number;
  /** Destroys crates in one hit (the cannon); otherwise crates just stop the shot. */
  readonly breaksCover: boolean;
  /**
   * Deals ×1.0 whatever it hits, front, side, rear or barrel (the plasma
   * caster, weapons design §10 Energy): it answers armor. The `Hit` still
   * reports the face struck.
   */
  readonly ignoresFaces?: boolean;
  /** Every limiter must allow a shot (architecture.md §4). At least one. */
  readonly limiters: readonly LimiterDef[];
  /**
   * A direct hit shoves the vehicle along the shot (the heavy cannon): its
   * velocity jumps by `impulse / mass` (u/s), on top of whatever its
   * locomotion does, and that push slows at `deceleration` u/s², like
   * friction. So a vehicle's slide (`(impulse / mass)² / 2 × deceleration`)
   * falls with the square of its mass. Splash doesn't push.
   */
  readonly knockback?: {
    /** mass × u/s: a 30-mass tank is pushed at `impulse / 30` u/s. */
    readonly impulse: number;
    /** u/s²; the same for every target for now (later perhaps per chassis: grip, braced legs). */
    readonly deceleration: number;
  };
  /**
   * A solid shell: goes straight through soldiers at full strength, felling each
   * one in its way (Brendan: they aren't armored). Uses up no `pierce`.
   */
  readonly throughInfantry?: boolean;
  /**
   * Slugs that punch through (the gauss gun, weapons design §10): the shot
   * passes through up to `count` tanks or crates, damaging each tank it passes
   * (a crate stays standing), and carries on at `falloff` × its damage each
   * time. Pillars and walls stop it as usual.
   */
  readonly pierce?: {
    readonly count: number;
    /** Damage multiplier after each thing pierced (0.6: 100% → 60%). */
    readonly falloff: number;
  };
  /**
   * A cone of fire (flamers, weapons design §10) instead of a projectile: each
   * tick the weapon fires, every tank whose nearest hull point is within
   * `range` u of the nozzle and inside `angle` (full width, rad), with line of
   * sight (cover blocks; other tanks don't), takes `damage` × one tick (so
   * `damage` is per second), at the side multiplier, as splash does. The
   * projectile fields are unused.
   */
  readonly cone?: {
    readonly range: number;
    readonly angle: number;
  };
  /** Sets what it hits burning (`Burning`). */
  readonly burn?: BurnDef;
  /**
   * Fires only when the vehicle is planted (the mortar, weapons design §10):
   * slower than `maxSpeed` u/s for at least `settleTime` s. The trigger can be
   * held while moving; the shot goes once it has settled.
   */
  readonly stationary?: {
    readonly maxSpeed: number;
    readonly settleTime: number;
  };
  /**
   * Render only (the sim ignores it): how big this weapon's shells, trails,
   * muzzle flash, recoil, casings and screen shake are drawn, × the look's
   * defaults. 1 when omitted. Lets one projectile look serve a light and a
   * heavy gun.
   */
  readonly visualScale?: number;
}

/** The physical gun barrel: what collides (M3-8b) and what the view draws. */
/** Every gun shape the render layer can build (P32). `cannon` takes its tube from the tank's body. */
export type GunModel =
  | 'cannon'
  | 'heavy-cannon'
  | 'autocannon'
  | 'machine-gun'
  | 'heavy-mg'
  | 'rotary'
  | 'grenade-launcher'
  | 'mortar'
  | 'missile-pod'
  | 'light-missile-pod'
  | 'heavy-rocket'
  | 'swarm-launcher'
  | 'gauss'
  | 'railgun'
  | 'laser'
  | 'plasma'
  | 'flamethrower'
  | 'flame-projector';

export interface BarrelDef {
  /** From the hardpoint to the muzzle (u). */
  readonly length: number;
  /** Half the barrel's widest point, muzzle brake included (u): its collision and clearance radius. */
  readonly radius: number;
  /** How the render layer draws it. */
  /** `none`: nothing drawn (a mine layer's chute is part of the hull). */
  readonly look: 'tube-brake' | 'thin-tube' | 'none';
  /** The gun's shape (P32); `look` is how it behaves when fired (recoil). Nothing is drawn without one. */
  readonly model?: GunModel;
  /** Whether the barrel is solid against walls, cover and tanks (M3-8b). */
  readonly collides: boolean;
}

export type LimiterDef =
  | ReloadLimiterDef
  | HeatLimiterDef
  | WindupLimiterDef
  | ChargeLimiterDef
  | MagazineLimiterDef
  | SpinLimiterDef
  | SemiLimiterDef
  | ReleaseLimiterDef
  | VolleyLimiterDef
  | ReactorLimiterDef
  | PrimeLimiterDef
  | StockLimiterDef;

/** Charges that come back one at a time (deployables, `StockLimiter`). */
export interface StockLimiterDef {
  readonly kind: 'stock';
  readonly charges: number;
  /** Seconds for each missing charge to come back, one after another. */
  readonly rechargeSeconds: number;
}

/** Charge, then sustain (the laser, `PrimeLimiter`): hold `seconds`, then it fires every tick while held. */
export interface PrimeLimiterDef {
  readonly kind: 'prime';
  readonly seconds: number;
}

/**
 * Draws on the vehicle's shared reactor (energy weapons, `ReactorLimiter`):
 * per second while it fires (the laser), per shot (the plasma caster), or both.
 */
export interface ReactorLimiterDef {
  readonly kind: 'reactor';
  /** Energy per second while it fires. */
  readonly drawPerSecond?: number;
  /** Energy per shot. */
  readonly drawPerShot?: number;
}

/**
 * Hold, then release the rack (the swarm launcher, `VolleyLimiter`): one
 * salvo of `groupSize` with nothing painted, every loaded round with targets
 * painted (Brendan); in bursts of `groupSize`, rounds `interval` s apart and
 * bursts `groupGap` s apart.
 * Each fired round reloads on its own in `reloadSeconds`.
 */
export interface VolleyLimiterDef {
  readonly kind: 'volley';
  readonly rounds: number;
  readonly groupSize: number;
  readonly interval: number;
  readonly groupGap: number;
  readonly reloadSeconds: number;
}

/**
 * Charge and release (the railgun): hold `chargeSeconds` to charge; it fires
 * once charged, by itself after `maxHold` s held or when let go sooner. Let go
 * before it's charged: nothing. Then `rechargeSeconds`. All whole ticks.
 */
export interface ReleaseLimiterDef {
  readonly kind: 'release';
  readonly chargeSeconds: number;
  /** Seconds it can be held once charged before it fires by itself; 0 fires the moment it's charged. */
  readonly maxHold: number;
  readonly rechargeSeconds: number;
  /** × the turret's traverse rate while charging. */
  readonly traverseWhileCharging: number;
}

/** Semi-auto: one shot per pull of the trigger (the grenade launcher). Holding never fires a second. */
export interface SemiLimiterDef {
  readonly kind: 'semi';
}

/**
 * Spin-up (the chain gun, weapons design §10): holding the trigger spins the
 * barrels up, and the rate climbs from `minRate` to `maxRate` rounds/s, one
 * round per barrel that comes to the top; releasing spins them down over
 * `spinDownSeconds`, so a quick re-press starts fast. While spun up the turret turns slower and the spread widens.
 */
export interface SpinLimiterDef {
  readonly kind: 'spin';
  /** Rounds/s when it starts firing, and at full spin. Slower than `minRate` it only spins. */
  readonly minRate: number;
  readonly maxRate: number;
  /** Seconds of holding from still to `minRate`, before the first round. */
  readonly startSeconds: number;
  /** Seconds of holding from `minRate` to full spin. */
  readonly spinUpSeconds: number;
  /** Seconds from full spin to still after release. */
  readonly spinDownSeconds: number;
  /** Spread at no spin, as a fraction of the weapon's `spread` (full spin = all of it). */
  readonly minSpreadFraction: number;
  /** Turret traverse at full spin, as a fraction of normal (1 = no slow). */
  readonly traverseAtFullSpin: number;
}

/**
 * A magazine fired one round per `interval` while held, reloaded only once
 * empty (the autocannon; weapons design §10: "on magazine empty, for now";
 * a top-up after a pause may come later). Gauss will use it too.
 */
export interface MagazineLimiterDef {
  readonly kind: 'magazine';
  readonly rounds: number;
  /** Seconds between rounds (whole ticks). */
  readonly interval: number;
  /** Seconds to reload the whole magazine once empty (whole ticks). */
  readonly reloadSeconds: number;
}

/** A fixed wait between shots: the cannon's reload, or a machine gun's cadence. */
export interface ReloadLimiterDef {
  readonly kind: 'reload';
  /** Seconds between shots (whole 60 Hz ticks, M3 plan D13). */
  readonly seconds: number;
}

/** Heat that builds per shot and locks the weapon out when full (GDD §4). */
export interface HeatLimiterDef {
  readonly kind: 'heat';
  /** Shots from cold to overheated. */
  readonly roundsToOverheat: number;
  /** Heat lost per second (full = 1) while the trigger is released or the weapon is locked out. */
  readonly coolPerSecond: number;
  /** After overheating, the weapon fires again once heat has fallen to this (0..1). */
  readonly rearmAt: number;
  /** × the turret's traverse rate while the trigger is held and it isn't locked out (the flame projector). */
  readonly traverseWhileFiring?: number;
}

/** Hold the trigger this long before each shot: the enemy fire telegraph (M4 plan D11). */
export interface WindupLimiterDef {
  readonly kind: 'windup';
  /** Seconds of held trigger, counted only once the gun is otherwise ready (whole ticks). */
  readonly seconds: number;
  /**
   * One windup per burst (M7-2b3): after a shot, more may follow without a new
   * one while they come within this many seconds. Left out, every shot needs its own.
   */
  readonly burstGap?: number;
}

/**
 * Tap or charge (walker spike missile pod, Brendan): a magazine of rounds,
 * each reloading on its own after it fires. Holding the trigger adds loaded
 * rounds to a volley one per `chargePerRound`; letting go fires them, and a
 * volley of the whole magazine fires by itself. A tap is a volley of one.
 * Timings in whole ticks.
 */
export interface ChargeLimiterDef {
  readonly kind: 'charge';
  /** Rounds the pod holds. */
  readonly magazine: number;
  /** Seconds each fired round takes to reload, independently of the others. */
  readonly reloadSeconds: number;
  /** Seconds of held trigger per round added to the volley (the first is added at once). */
  readonly chargePerRound: number;
  /** Seconds between a volley's rounds. */
  readonly volleyInterval: number;
  /** Least time from the end of one volley (or tap) to the start of the next charge. */
  readonly gap: number;
}

/** What a barricade deployer stands up, and where (walker spike). */
export interface BarricadeDeployDef {
  /** Across the aim (u). */
  readonly width: number;
  /** Along the aim (u). */
  readonly depth: number;
  /** Worn down by every direct hit, whatever its weapon (no armor faces). */
  readonly health: number;
  /** Space left between the tank (hull or longest barrel, whichever reaches further) and the barricade (u). */
  readonly gap: number;
}

/** What a sentry deployer places, and how (walker spike). */
export interface SentryDeployDef {
  /** The sentry itself: a vehicle def with `static` locomotion and a `lifetime`. */
  readonly vehicle: VehicleDef;
  /** How it picks and shoots targets. */
  readonly ai: SentryAiDef;
  /** Space left between the tank's hull and the sentry (u). */
  readonly gap: number;
}
