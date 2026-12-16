import { clamp, lerp } from '../../core/scalar';
import type { SpinLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when asking whether a barrel has reached the top. */
const TURN_EPSILON = 1e-9;

/**
 * Spin-up (chain gun, weapons design §10). Like a real rotary gun, it fires
 * once each time a barrel comes to the top, so one number, `spin`, is at once
 * the barrels' speed, the fire rate and the HUD's percentage, all as a
 * fraction of full (P51). Pressing kicks the barrels straight to `minRate`
 * and they climb to `maxRate` while held; releasing lets them coast to a stop
 * with a barrel at the top, so a press from rest fires at once. Spin also
 * widens the spread and slows the turret (`spreadScale`, `traverseFactor`).
 * Pair with a `HeatLimiter` for the overheat.
 */
export class SpinLimiter implements FireLimiter {
  /** Turning speed and fire rate, as a fraction of `maxRate`. */
  private spin = 0;
  /** Barrels that have come to the top so far; the fraction is how far along the next one is. */
  private turned = 0;
  private previousTurned = 0;
  /** A barrel came to the top this tick, with the trigger held. */
  private ready = false;
  /** Where the barrels will come to rest and how fast they slow (spin per second); set on release. */
  private coast: { readonly stopAt: number; readonly slowing: number } | undefined;
  /** The spin a press starts at: `minRate`. */
  private readonly idle: number;

  constructor(private readonly def: SpinLimiterDef) {
    this.idle = def.minRate / def.maxRate;
  }

  canFire(): boolean {
    return this.ready || this.spin === 0;
  }

  onFired(): void {
    this.ready = false;
  }

  update(dt: number, triggerHeld: boolean): void {
    this.previousTurned = this.turned;
    if (triggerHeld) {
      this.drive(dt);
    } else {
      this.ready = false;
      this.slowDown(dt);
    }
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
    return { spin: this.spin, turned: this.turned, slowing: this.coast?.slowing ?? 0 };
  }

  private drive(dt: number): void {
    const fromRest = this.spin === 0;
    this.coast = undefined;
    const gain = ((1 - this.idle) * dt) / this.def.spinUpSeconds;
    this.spin = Math.min(1, Math.max(this.spin, this.idle) + gain);
    this.turned += this.spin * this.def.maxRate * dt;
    this.ready = fromRest || barrelsPassed(this.turned) > barrelsPassed(this.previousTurned);
  }

  private slowDown(dt: number): void {
    if (this.spin === 0) {
      return;
    }
    this.coast ??= this.planCoast();
    const before = this.spin;
    this.spin = Math.max(0, before - this.coast.slowing * dt);
    this.turned =
      this.spin === 0
        ? this.coast.stopAt
        : this.turned + ((before + this.spin) / 2) * this.def.maxRate * dt;
  }

  /** Slows a little more gently than `spinDownSeconds` asks, to stop with a barrel exactly at the top. */
  private planCoast(): { readonly stopAt: number; readonly slowing: number } {
    const { maxRate, spinDownSeconds } = this.def;
    const energy = (this.spin * this.spin * maxRate) / 2;
    const stopAt = Math.ceil(this.turned + energy * spinDownSeconds - TURN_EPSILON);
    return { stopAt, slowing: energy / (stopAt - this.turned) };
  }

  /** 0 at `minRate` or slower, 1 at full spin. */
  private windUp(): number {
    return clamp((this.spin - this.idle) / (1 - this.idle), 0, 1);
  }
}

function barrelsPassed(turned: number): number {
  return Math.floor(turned + TURN_EPSILON);
}
