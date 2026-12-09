/**
 * A weapon as plain data (CLAUDE.md rule 8), in designer terms: seconds,
 * rounds, rates. Per-shot numbers are derived from these by the limiters.
 * Values live in `src/sim/defs/weapons.ts` (GDD §4, M3 plan).
 */
export interface WeaponDef {
  readonly name: string;
  /** Fits only hardpoints of this size (M3 plan D14). */
  readonly size: 'small' | 'large';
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
    /** How the render layer draws it: a heavy shell, a bright tracer streak, or a missile. */
    readonly look: 'shell' | 'tracer' | 'missile';
    /**
     * Rockets (walker spike): leaves the muzzle at this speed (u/s) and
     * accelerates at `acceleration` (u/s²) up to `speed`. Omitted: flies at
     * `speed` from the start.
     */
    readonly launchSpeed?: number;
    readonly acceleration?: number;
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
  /** Full width of the random spread cone (rad); 0 = perfectly accurate. */
  readonly spread: number;
  /** Destroys crates in one hit (the cannon); otherwise crates just stop the shot. */
  readonly breaksCover: boolean;
  /** Every limiter must allow a shot (architecture.md §4). At least one. */
  readonly limiters: readonly LimiterDef[];
}

/** The physical gun barrel: what collides (M3-8b) and what the view draws. */
export interface BarrelDef {
  /** From the hardpoint to the muzzle (u). */
  readonly length: number;
  /** Half the barrel's widest point, muzzle brake included (u): its collision and clearance radius. */
  readonly radius: number;
  /** How the render layer draws it. */
  readonly look: 'tube-brake' | 'thin-tube';
  /** Whether the barrel is solid against walls, cover and tanks (M3-8b). */
  readonly collides: boolean;
}

export type LimiterDef = ReloadLimiterDef | HeatLimiterDef | WindupLimiterDef | ChargeLimiterDef;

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
}

/** Hold the trigger this long before each shot: the enemy fire telegraph (M4 plan D11). */
export interface WindupLimiterDef {
  readonly kind: 'windup';
  /** Seconds of held trigger, counted only once the gun is otherwise ready (whole ticks). */
  readonly seconds: number;
}

/**
 * Tap or charge (walker spike missile pod): a tap fires one shot when the
 * trigger is let go; holding charges, and a full charge fires a rapid salvo
 * by itself. Each has its own cooldown. Timings in whole ticks.
 */
export interface ChargeLimiterDef {
  readonly kind: 'charge';
  /** Seconds after a single (tapped) shot before the weapon is ready again. */
  readonly cooldown: number;
  /** Seconds the trigger must be held, once ready, to charge a salvo. */
  readonly chargeTime: number;
  /** Shots in a salvo. */
  readonly salvoRounds: number;
  /** Seconds between a salvo's shots. */
  readonly salvoInterval: number;
  /** Seconds after a salvo's last shot before the weapon is ready again. */
  readonly salvoCooldown: number;
}
