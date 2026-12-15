import type { StockLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting down in whole ticks (as `ReloadLimiter`). */
const TIME_EPSILON = 1e-9;

/**
 * A stock of charges that come back one at a time (walker spike, deployables:
 * the mine layer): each shot takes one; while any are missing, one returns
 * every `rechargeSeconds`. Firing doesn't pause the recharge.
 *
 * Each charge has a fixed place, like the rocket pod's rounds (P18, Brendan),
 * so its pip never moves: a shot takes the leftmost loaded one, and places
 * come back in the order they were spent. The places are only for display;
 * the rules are the count and the wait.
 */
export class StockLimiter implements FireLimiter {
  private count: number;
  /** Seconds until the next charge comes back (while any are missing). */
  private wait = 0;
  /** Each place: loaded or spent. */
  private readonly loaded: boolean[];
  /** Spent places, first spent first: the head is the one coming back. */
  private readonly spent: number[] = [];

  constructor(private readonly def: StockLimiterDef) {
    this.count = def.charges;
    this.loaded = Array<boolean>(def.charges).fill(true);
  }

  canFire(): boolean {
    return this.count > 0;
  }

  onFired(): void {
    if (this.count === this.def.charges) {
      this.wait = this.def.rechargeSeconds;
    }
    this.count--;
    const place = this.loaded.indexOf(true);
    if (place >= 0) {
      this.loaded[place] = false;
      this.spent.push(place);
    }
  }

  update(dt: number): void {
    if (this.count >= this.def.charges) {
      return;
    }
    this.wait -= dt;
    if (this.wait <= TIME_EPSILON) {
      this.count++;
      const place = this.spent.shift();
      if (place !== undefined) {
        this.loaded[place] = true;
      }
      this.wait = this.count < this.def.charges ? this.def.rechargeSeconds + this.wait : 0;
    }
  }

  describe(): LimiterStatus {
    // Fixed places: loaded ones full, the first spent coming back, the rest empty.
    const progress = Math.min(1, Math.max(0, 1 - this.wait / this.def.rechargeSeconds));
    const coming = this.spent[0];
    const rounds = this.loaded.map((loaded, i) => (loaded ? 1 : i === coming ? progress : 0));
    return { kind: 'stock', count: this.count, rounds };
  }

  snapshot(): Readonly<Record<string, number>> {
    // Spent places in order (+1, so place 0 counts), as one number: the display state too.
    const spent = this.spent.reduce((code, place) => code * 10 + place + 1, 0);
    return { count: this.count, wait: this.wait, spent };
  }
}
