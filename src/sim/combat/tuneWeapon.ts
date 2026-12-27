import { TICK_RATE } from '../core/time';
import type { BarrelDef, LimiterDef, WeaponDef, WindupLimiterDef } from './WeaponDef';

/**
 * How one vehicle's copy of a weapon differs from the weapon itself (P65).
 * Plain numbers are factors (0.5: half); anything left out stays as it is.
 */
export interface WeaponTuning {
  readonly damage?: number;
  /** × the shot's speed. */
  readonly shotSpeed?: number;
  /** × every reload (a cannon's, a magazine's or volley's, the recharge after a release): 0.8 fires faster. */
  readonly reload?: number;
  /** Added to the spread cone (rad): a factor would leave a perfectly straight gun straight. */
  readonly addSpread?: number;
  readonly heat?: {
    /** × the rounds it fires before overheating. */
    readonly capacity?: number;
    /** × how fast it cools. */
    readonly cooling?: number;
    /** Replaces the heat (0 … 1) it has to cool to after overheating. */
    readonly rearmAt?: number;
  };
  /** A warning before each shot or burst: the enemies' fire telegraph. */
  readonly warning?: Omit<WindupLimiterDef, 'kind'>;
  /** Doesn't shove what it hits, if the weapon does. */
  readonly noKnockback?: boolean;
  /** A barrel cut to fit the vehicle. */
  readonly barrel?: Partial<BarrelDef>;
  /** Added to a deployable's charges (campaign cards: +1 mine). */
  readonly addCharges?: number;
}

/**
 * The same weapon with other numbers (P65): how enemies carry the player's
 * weapons, and how upgrades can improve one during a run. It keeps its name,
 * since it is the same gun. Times land on whole ticks and rounds on whole
 * rounds, as every weapon's must.
 */
export function tuneWeapon(base: WeaponDef, tuning: WeaponTuning): WeaponDef {
  const { damage = 1, shotSpeed = 1, addSpread = 0, warning, noKnockback, barrel } = tuning;
  const { knockback, ...rest } = base;
  return {
    ...rest,
    ...(knockback === undefined || noKnockback === true ? {} : { knockback }),
    barrel: { ...base.barrel, ...barrel },
    damage: base.damage * damage,
    projectile: { ...base.projectile, speed: base.projectile.speed * shotSpeed },
    spread: base.spread + addSpread,
    limiters: [
      ...base.limiters.map((limiter) => tuneLimiter(limiter, tuning)),
      ...(warning === undefined ? [] : [{ kind: 'windup', ...warning } as const]),
    ],
  };
}

function tuneLimiter(
  limiter: LimiterDef,
  { reload = 1, heat = {}, addCharges = 0 }: WeaponTuning,
): LimiterDef {
  if (limiter.kind === 'stock') {
    return { ...limiter, charges: limiter.charges + addCharges };
  }
  if (limiter.kind === 'reload') {
    return { ...limiter, seconds: wholeTicks(limiter.seconds * reload) };
  }
  if (limiter.kind === 'magazine' || limiter.kind === 'volley') {
    return { ...limiter, reloadSeconds: wholeTicks(limiter.reloadSeconds * reload) };
  }
  if (limiter.kind === 'release') {
    return { ...limiter, rechargeSeconds: wholeTicks(limiter.rechargeSeconds * reload) };
  }
  if (limiter.kind === 'heat') {
    const { capacity = 1, cooling = 1, rearmAt = limiter.rearmAt } = heat;
    return {
      ...limiter,
      roundsToOverheat: Math.max(1, Math.round(limiter.roundsToOverheat * capacity)),
      coolPerSecond: limiter.coolPerSecond * cooling,
      rearmAt,
    };
  }
  return limiter;
}

function wholeTicks(seconds: number): number {
  return Math.max(1, Math.round(seconds * TICK_RATE)) / TICK_RATE;
}

/** Whether `reload` tuning changes `weapon`: it has a reload, a magazine's or a volley's, or a recharge after release. */
export function reloads(weapon: WeaponDef): boolean {
  return weapon.limiters.some(
    (limiter) =>
      limiter.kind === 'reload' ||
      limiter.kind === 'magazine' ||
      limiter.kind === 'volley' ||
      limiter.kind === 'release',
  );
}
