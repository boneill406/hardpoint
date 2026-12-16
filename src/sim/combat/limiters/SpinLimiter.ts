import { clamp, lerp } from '../../core/scalar';
import type { SpinLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when asking whether a barrel has reached the top, or the spin its threshold. */
const EPSILON = 1e-9;

/**
 * Spin-up (chain gun, weapons design §10). Like a real rotary gun, it fires
 * once each time a barrel comes to the top, so one number, `spin`, is at once
 * the barrels' speed, the fire rate and the HUD's percentage, all as a
 * fraction of full (P51). Pressing spins the barrels quickly up to `minRate`,
 * where the first round leaves (P54), and on to `maxRate` while held;
 * releasing lets them run down, so a quick re-press is already past the
 * threshold. Spin also widens the spread and slows the turret (`spreadScale`,
 * `traverseFactor`). Pair with a `HeatLimiter` for the overheat.
 */
export class SpinLimiter implements FireLimiter {
  /** Turning speed and fire rate, as a fraction of `maxRate`. */
  private spin = 0;
  /** Barrels that have come to the top so far; the fraction is how far along the next one is. */
  private turned = 0;
  private previousTurned = 0;
  /** A barrel came to the top this tick, with the trigger held and the spin past its threshold. */
  private ready = false;
  /** The spin it starts firing at: `minRate`. */
  private readonly threshold: number;

  constructor(private readonly def: SpinLimiterDef) {
    this.threshold = def.minRate / def.maxRate;
  }

  canFire(): boolean {
    return this.ready;
  }

  onFired(): void {
    this.ready = false;
  }

  update(dt: number, triggerHeld: boolean): void {
    this.spin = triggerHeld
      ? this.spunUp(dt)
      : Math.max(0, this.spin - dt / this.def.spinDownSeconds);
    this.previousTurned = this.turned;
    this.turned += this.spin * this.def.maxRate * dt;
    this.ready =
      triggerHeld &&
      this.spin >= this.threshold - EPSILON &&
      barrelsPassed(this.turned) > barrelsPassed(this.previousTurned);
  }

  spreadScale(): number {
    return lerp(this.def.minSpreadFraction, 1, this.windUp());
  }

  traverseFactor(): number {
    return lerp(1, this.def.traverseAtFullSpin, this.windUp());
  }

  describe(): LimiterStatus {
    const { spin, turned, previousTurned } = this;
    return { kind: 'spin', spin, turned, previousTurned };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { spin: this.spin, turned: this.turned };
  }

  /** Quickly up to the threshold, so the first round isn't long in coming, then the slower climb. */
  private spunUp(dt: number): number {
    const { threshold, def } = this;
    if (this.spin < threshold - EPSILON) {
      return Math.min(threshold, this.spin + (threshold * dt) / def.startSeconds);
    }
    return Math.min(1, this.spin + ((1 - threshold) * dt) / def.spinUpSeconds);
  }

  /** 0 at the firing threshold or slower, 1 at full spin. */
  private windUp(): number {
    return clamp((this.spin - this.threshold) / (1 - this.threshold), 0, 1);
  }
}

function barrelsPassed(turned: number): number {
  return Math.floor(turned + EPSILON);
}
