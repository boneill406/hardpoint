import type { ChargeLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting down in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'ready' }
  | { readonly phase: 'charging'; held: number }
  /** Let go before a full charge: one shot, this tick. */
  | { readonly phase: 'release' }
  | { readonly phase: 'salvo'; left: number; wait: number }
  | { readonly phase: 'cooldown'; left: number; readonly total: number };

/**
 * Tap or charge (walker spike, Brendan): a tap fires one missile when the
 * trigger is let go; holding charges for `chargeTime`, and a full charge fires
 * `salvoRounds` missiles `salvoInterval` apart by itself. A single shot is
 * followed by `cooldown`, a salvo by `salvoCooldown`; charging starts only
 * once the weapon is ready. Shots it wants without the trigger held (the
 * release shot, the salvo) are asked for through `firesUnheld`.
 */
export class ChargeLimiter implements FireLimiter {
  private state: State = { phase: 'ready' };

  constructor(private readonly def: ChargeLimiterDef) {}

  update(dt: number, triggerHeld: boolean): void {
    const { state } = this;
    switch (state.phase) {
      case 'ready':
        if (triggerHeld) {
          this.state = { phase: 'charging', held: dt };
          this.checkCharged();
        }
        return;
      case 'charging':
        if (!triggerHeld) {
          this.state = { phase: 'release' };
          return;
        }
        state.held += dt;
        this.checkCharged();
        return;
      case 'release':
        return;
      case 'salvo':
        state.wait = Math.max(0, state.wait - dt);
        return;
      case 'cooldown':
        state.left = Math.max(0, state.left - dt);
        if (state.left <= TIME_EPSILON) {
          this.state = { phase: 'ready' };
          // A trigger still held from before starts charging straight away.
          if (triggerHeld) {
            this.state = { phase: 'charging', held: 0 };
          }
        }
        return;
    }
  }

  /** Only the release shot and salvo shots: a held trigger itself never fires this weapon. */
  canFire(): boolean {
    const { state } = this;
    return state.phase === 'release' || (state.phase === 'salvo' && state.wait <= TIME_EPSILON);
  }

  firesUnheld(): boolean {
    return this.canFire();
  }

  onFired(): void {
    const { state } = this;
    if (state.phase === 'release') {
      this.cooldown(this.def.cooldown);
    } else if (state.phase === 'salvo') {
      state.left -= 1;
      state.wait = this.def.salvoInterval;
      if (state.left <= 0) {
        this.cooldown(this.def.salvoCooldown);
      }
    }
  }

  describe(): LimiterStatus {
    const { state } = this;
    switch (state.phase) {
      case 'ready':
        return { kind: 'charge', phase: 'ready', progress: 1 };
      case 'charging':
        return {
          kind: 'charge',
          phase: 'charging',
          progress: Math.min(1, state.held / this.def.chargeTime),
        };
      case 'release':
      case 'salvo':
        return { kind: 'charge', phase: 'firing', progress: 1 };
      case 'cooldown':
        return { kind: 'charge', phase: 'cooldown', progress: 1 - state.left / state.total };
    }
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['ready', 'charging', 'release', 'salvo', 'cooldown'].indexOf(state.phase);
    switch (state.phase) {
      case 'charging':
        return { phase, held: state.held };
      case 'salvo':
        return { phase, left: state.left, wait: state.wait };
      case 'cooldown':
        return { phase, left: state.left };
      default:
        return { phase };
    }
  }

  private checkCharged(): void {
    if (this.state.phase === 'charging' && this.state.held + TIME_EPSILON >= this.def.chargeTime) {
      this.state = { phase: 'salvo', left: this.def.salvoRounds, wait: 0 };
    }
  }

  private cooldown(seconds: number): void {
    this.state = { phase: 'cooldown', left: seconds, total: seconds };
  }
}
