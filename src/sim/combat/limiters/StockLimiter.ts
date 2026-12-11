import type { StockLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting down in whole ticks (as `ReloadLimiter`). */
const TIME_EPSILON = 1e-9;

/**
 * A stock of charges that come back one at a time (walker spike, deployables:
 * the mine layer): each shot takes one; while any are missing, one returns
 * every `rechargeSeconds`. Firing doesn't pause the recharge.
 */
export class StockLimiter implements FireLimiter {
  private count: number;
  /** Seconds until the next charge comes back (while any are missing). */
  private wait = 0;

  constructor(private readonly def: StockLimiterDef) {
    this.count = def.charges;
  }

  canFire(): boolean {
    return this.count > 0;
  }

  onFired(): void {
    if (this.count === this.def.charges) {
      this.wait = this.def.rechargeSeconds;
    }
    this.count--;
  }

  update(dt: number): void {
    if (this.count >= this.def.charges) {
      return;
    }
    this.wait -= dt;
    if (this.wait <= TIME_EPSILON) {
      this.count++;
      this.wait = this.count < this.def.charges ? this.def.rechargeSeconds + this.wait : 0;
    }
  }

  describe(): LimiterStatus {
    // Fixed places: full ones first, then the one coming back, then the empty ones.
    const progress = 1 - this.wait / this.def.rechargeSeconds;
    const rounds = Array.from({ length: this.def.charges }, (_, i) =>
      i < this.count ? 1 : i === this.count ? progress : 0,
    );
    return { kind: 'stock', count: this.count, rounds };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { count: this.count, wait: this.wait };
  }
}
