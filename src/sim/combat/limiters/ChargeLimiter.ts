import type { ChargeLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting time in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'idle' }
  | { readonly phase: 'charging'; held: number }
  | { readonly phase: 'firing'; left: number; wait: number };

/**
 * Tap or charge (walker spike, Brendan). The pod holds `magazine` rounds;
 * each fired round reloads on its own timer (`reloadSeconds`). Holding the
 * trigger adds loaded rounds to a volley, the first at once and one more each
 * `chargePerRound`; letting go fires the volley, `volleyInterval` apart, and
 * a volley of the whole magazine fires by itself. A quick tap is a volley of
 * one. The charge can only count rounds that are loaded: with fewer, it waits
 * at that number (and picks up rounds that reload meanwhile). After a volley
 * the next charge can start only after `gap`.
 *
 * Its shots come with the trigger up (on release, and the rest of a volley),
 * so it asks for them through `firesUnheld`; a held trigger never fires it.
 */
export class ChargeLimiter implements FireLimiter {
  private state: State = { phase: 'idle' };
  /** Seconds until each round is loaded again (0 = loaded). */
  private readonly reloads: number[];
  private gapLeft = 0;

  constructor(private readonly def: ChargeLimiterDef) {
    this.reloads = Array<number>(def.magazine).fill(0);
  }

  update(dt: number, triggerHeld: boolean): void {
    for (let i = 0; i < this.reloads.length; i++) {
      this.reloads[i] = Math.max(0, (this.reloads[i] ?? 0) - dt);
    }
    this.gapLeft = Math.max(0, this.gapLeft - dt);
    const { state } = this;
    switch (state.phase) {
      case 'idle':
        if (triggerHeld && this.loaded() > 0 && this.gapLeft <= TIME_EPSILON) {
          this.state = { phase: 'charging', held: 0 };
        }
        return;
      case 'charging':
        if (!triggerHeld) {
          this.state = { phase: 'firing', left: this.volley(state.held), wait: 0 };
          return;
        }
        state.held += dt;
        if (this.volley(state.held) === this.def.magazine) {
          this.state = { phase: 'firing', left: this.def.magazine, wait: 0 };
        }
        return;
      case 'firing':
        state.wait = Math.max(0, state.wait - dt);
        return;
    }
  }

  canFire(): boolean {
    const { state } = this;
    return state.phase === 'firing' && state.wait <= TIME_EPSILON && this.loaded() > 0;
  }

  firesUnheld(): boolean {
    return this.canFire();
  }

  onFired(): void {
    const { state } = this;
    if (state.phase !== 'firing') {
      return;
    }
    const round = this.reloads.findIndex((left) => left <= TIME_EPSILON);
    if (round >= 0) {
      this.reloads[round] = this.def.reloadSeconds;
    }
    state.left -= 1;
    state.wait = this.def.volleyInterval;
    if (state.left <= 0 || this.loaded() === 0) {
      this.state = { phase: 'idle' };
      this.gapLeft = this.def.gap;
    }
  }

  describe(): LimiterStatus {
    const { state } = this;
    const rounds = this.reloads.map((left) => 1 - left / this.def.reloadSeconds);
    switch (state.phase) {
      case 'idle':
        return { kind: 'charge', phase: 'idle', volley: 0, rounds };
      case 'charging':
        return { kind: 'charge', phase: 'charging', volley: this.volley(state.held), rounds };
      case 'firing':
        return { kind: 'charge', phase: 'firing', volley: state.left, rounds };
    }
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['idle', 'charging', 'firing'].indexOf(state.phase);
    const reloads = Object.fromEntries(this.reloads.map((left, i) => [`reload${i}`, left]));
    const extra: Record<string, number> = {};
    if (state.phase === 'charging') {
      extra.held = state.held;
    } else if (state.phase === 'firing') {
      extra.left = state.left;
      extra.wait = state.wait;
    }
    return { phase, gap: this.gapLeft, ...reloads, ...extra };
  }

  private loaded(): number {
    return this.reloads.filter((left) => left <= TIME_EPSILON).length;
  }

  /**
   * Rounds a charge held for `held` s adds: the first at once, one more per
   * `chargePerRound` (half the full charge = half the magazine), never more
   * than are loaded.
   */
  private volley(held: number): number {
    const charged = Math.floor(held / this.def.chargePerRound + TIME_EPSILON);
    return Math.min(this.loaded(), Math.max(1, charged));
  }
}
