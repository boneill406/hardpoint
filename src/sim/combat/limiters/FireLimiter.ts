/** What a limiter tells the HUD (M3-6): a reload bar or a heat bar. */
export type LimiterStatus =
  | ReloadStatus
  | HeatStatus
  | WindupStatus
  | ChargeStatus
  | MagazineStatus
  | SpinStatus
  | SemiStatus
  | ReleaseStatus
  | VolleyStatus
  | ReactorStatus
  | PrimeStatus
  | StockStatus;

/** Charges that come back one at a time (the mine layer). */
export interface StockStatus {
  readonly kind: 'stock';
  readonly count: number;
  /** One entry per charge, in fixed places (P18): 1 ready, the one coming back 0 … 1, the rest 0. */
  readonly rounds: readonly number[];
}

/** Charge, then sustain (the laser). */
export interface PrimeStatus {
  readonly kind: 'prime';
  readonly phase: 'idle' | 'charging' | 'live';
  /** 0 … 1 through the charge; 1 while live. */
  readonly progress: number;
}

/** An energy weapon (the laser): its vehicle's shared reactor. */
export interface ReactorStatus {
  readonly kind: 'reactor';
  /** 0 empty … 1 full. */
  readonly energy: number;
  /** Ran dry; nothing fires until it is back to `rearmAt`. */
  readonly locked: boolean;
  readonly rearmAt: number;
}

/** A hold-then-release rack (the swarm launcher). */
export interface VolleyStatus {
  readonly kind: 'volley';
  /** `held`: the trigger is down with rounds loaded (the launcher paints targets). */
  readonly phase: 'idle' | 'held' | 'firing';
  /** Rounds loaded now. */
  readonly loaded: number;
  /** One entry per round, in fixed places: 0 just fired … 1 loaded. */
  readonly rounds: readonly number[];
}

/** A charge-and-release weapon (the railgun). */
export interface ReleaseStatus {
  readonly kind: 'release';
  readonly phase: 'recharging' | 'ready' | 'charging' | 'charged';
  /** Through the recharge or the charge, 0 … 1; 1 when ready or charged. */
  readonly progress: number;
}

/** Semi-auto: whether the trigger has been let go since the last shot. */
export interface SemiStatus {
  readonly kind: 'semi';
  readonly armed: boolean;
}

/** A spin-up weapon (chain gun): how fast its barrels turn. */
export interface SpinStatus {
  readonly kind: 'spin';
  /** Barrel speed and fire rate alike, as a fraction of full: 0 still … 1 full spin. */
  readonly spin: number;
  /** Barrels that have come to the top (one shot each while firing), now and a tick ago. */
  readonly turned: number;
  readonly previousTurned: number;
}

/** A magazine weapon (autocannon): rounds left, and the reload once it's empty. */
export interface MagazineStatus {
  readonly kind: 'magazine';
  readonly loaded: number;
  readonly rounds: number;
  /** 0 … 1 through the reload while reloading; 1 otherwise. */
  readonly reload: number;
  readonly reloading: boolean;
}

export interface ReloadStatus {
  readonly kind: 'reload';
  /** 0 just fired … 1 ready. */
  readonly progress: number;
}

export interface HeatStatus {
  readonly kind: 'heat';
  /** 0 cold … 1 full. */
  readonly heat: number;
  readonly overheated: boolean;
}

/** A windup in progress (M4-5): drives the fire telegraph. */
export interface WindupStatus {
  readonly kind: 'windup';
  /** 0 … 1 through the windup. */
  readonly progress: number;
  readonly active: boolean;
}

/** A tap-or-charge weapon (walker spike missile pod). */
export interface ChargeStatus {
  readonly kind: 'charge';
  readonly phase: 'idle' | 'charging' | 'firing';
  /** Rounds added to the volley so far (charging) or still to fire (firing); 0 when idle. */
  readonly volley: number;
  /** One entry per round in the magazine: 0 just fired … 1 loaded. */
  readonly rounds: readonly number[];
}

/**
 * One rule that can stop a weapon firing (architecture.md §4). A weapon fires
 * only when **all** its limiters allow, so new firing styles (ammo, burst,
 * charge-up) are new limiters, not new weapons.
 */
export interface FireLimiter {
  canFire(): boolean;
  /** The weapon fired this tick. */
  onFired(): void;
  /**
   * Advances time by one tick, before the weapon tries to fire. `triggerHeld`
   * lets heat-style limiters cool only while the player isn't firing.
   */
  update(dt: number, triggerHeld: boolean): void;
  /**
   * True when this limiter wants a shot this tick with the trigger *not* held
   * (walker spike): a charge weapon fires its tapped shot on release and the
   * rest of a salvo by itself. Most limiters only ever gate a held trigger and
   * leave this out.
   */
  firesUnheld?(): boolean;
  /**
   * Multiplies the weapon's `spread` for the next shot (the chain gun widens
   * as it spins up). 1 when left out.
   */
  spreadScale?(): number;
  /**
   * Multiplies the vehicle's turret traverse rate while this weapon is in this
   * state (a spun-up chain gun slows the turret). The vehicle takes the lowest
   * across its weapons. 1 when left out.
   */
  traverseFactor?(): number;
  describe(): LimiterStatus;
  /** Internal state as plain numbers, for determinism checks. */
  snapshot(): Readonly<Record<string, number>>;
}
