import type { MagazineLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting down in whole ticks (as `ReloadLimiter`). */
const TIME_EPSILON = 1e-9;

/**
 * A magazine (autocannon, weapons design §10): one round per `interval` while
 * the trigger is held, and when the last round goes, a full reload. Nothing
 * reloads until the magazine is empty, so a burst is a commitment: stop
 * early and the rest wait for you, but you can't top up.
 */
export class MagazineLimiter implements FireLimiter {
  private loaded: number;
  /** Seconds until the next round may fire (the interval, or the reload). */
  private wait = 0;
  private reloading = false;

  constructor(private readonly def: MagazineLimiterDef) {
    this.loaded = def.rounds;
  }

  canFire(): boolean {
    return this.loaded > 0 && this.wait <= TIME_EPSILON;
  }

  onFired(): void {
    this.loaded--;
    if (this.loaded === 0) {
      this.reloading = true;
      this.wait = this.def.reloadSeconds;
    } else {
      this.wait = this.def.interval;
    }
  }

  update(dt: number): void {
    this.wait = Math.max(0, this.wait - dt);
    if (this.reloading && this.wait <= TIME_EPSILON) {
      this.reloading = false;
      this.loaded = this.def.rounds;
    }
  }

  describe(): LimiterStatus {
    return {
      kind: 'magazine',
      loaded: this.loaded,
      rounds: this.def.rounds,
      reload: this.reloading ? 1 - this.wait / this.def.reloadSeconds : 1,
      reloading: this.reloading,
    };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { loaded: this.loaded, wait: this.wait };
  }
}
