import { clamp, lerp } from '../../core/scalar';
import type { SpinLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting down (as `ReloadLimiter`). */
const TIME_EPSILON = 1e-9;

/**
 * Spin-up (chain gun, weapons design §10). Holding the trigger spins the
 * barrels up; the gap between rounds is `1 / rate`, and the rate climbs with
 * spin from `minRate` to `maxRate`. The gap carries its fraction of a tick
 * over to the next round, so in-between rates average out right instead of
 * rounding to whole ticks. Releasing spins down, so a quick re-press starts
 * fast. Spin also widens the spread and slows the turret (`spreadScale`,
 * `traverseFactor`). Pair with a `HeatLimiter` for the overheat.
 */
export class SpinLimiter implements FireLimiter {
  private spin = 0;
  /** Seconds until the next round; may dip just below 0 to carry a fraction of a tick. */
  private cooldown = 0;

  constructor(private readonly def: SpinLimiterDef) {}

  canFire(): boolean {
    return this.cooldown <= TIME_EPSILON;
  }

  onFired(): void {
    this.cooldown += 1 / this.rate();
  }

  update(dt: number, triggerHeld: boolean): void {
    const change = triggerHeld ? dt / this.def.spinUpSeconds : -dt / this.def.spinDownSeconds;
    this.spin = clamp(this.spin + change, 0, 1);
    // Carry at most one tick's fraction, so a pause (heat, release) never banks shots.
    this.cooldown = Math.max(-dt, this.cooldown - dt);
    if (!triggerHeld) {
      this.cooldown = Math.max(0, this.cooldown);
    }
  }

  spreadScale(): number {
    return lerp(this.def.minSpreadFraction, 1, this.spin);
  }

  traverseFactor(): number {
    return lerp(1, this.def.traverseAtFullSpin, this.spin);
  }

  describe(): LimiterStatus {
    return { kind: 'spin', spin: this.spin };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { spin: this.spin, cooldown: this.cooldown };
  }

  private rate(): number {
    return lerp(this.def.minRate, this.def.maxRate, this.spin);
  }
}
