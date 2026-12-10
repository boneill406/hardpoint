import type { ReleaseLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting time in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'recharging'; left: number }
  | { readonly phase: 'ready' }
  | { readonly phase: 'charging'; held: number }
  | { readonly phase: 'charged'; heldFor: number; fireNow: boolean };

/**
 * Charge and release (the railgun, weapons design §10). Holding the trigger
 * charges it over `chargeSeconds`; let go before it is full and nothing fires
 * (the charge is lost). Once full it fires by itself after `maxHold` s held
 * (0: the moment it's charged; Brendan: it can't be held charged for long),
 * or as soon as the trigger is let go within that time. Then it recharges for
 * `rechargeSeconds`, and the next charge needs a fresh pull. While charging,
 * the turret traverses at `traverseWhileCharging` × its rate.
 *
 * A shot on release comes with the trigger up, so it asks for it through
 * `firesUnheld`.
 */
export class ReleaseLimiter implements FireLimiter {
  private state: State = { phase: 'ready' };
  /** After a shot, the trigger must be let go before the next charge can start. */
  private needsRelease = false;

  constructor(private readonly def: ReleaseLimiterDef) {}

  update(dt: number, triggerHeld: boolean): void {
    if (!triggerHeld) {
      this.needsRelease = false;
    }
    const { state } = this;
    switch (state.phase) {
      case 'recharging':
        state.left = Math.max(0, state.left - dt);
        if (state.left <= TIME_EPSILON) {
          this.state = { phase: 'ready' };
        }
        return;
      case 'ready':
        if (triggerHeld && !this.needsRelease) {
          this.state = { phase: 'charging', held: 0 };
        }
        return;
      case 'charging':
        if (!triggerHeld) {
          this.state = { phase: 'ready' };
          return;
        }
        state.held += dt;
        if (state.held + TIME_EPSILON >= this.def.chargeSeconds) {
          this.state = {
            phase: 'charged',
            heldFor: 0,
            fireNow: this.def.maxHold <= TIME_EPSILON,
          };
        }
        return;
      case 'charged':
        if (!triggerHeld) {
          state.fireNow = true;
          return;
        }
        state.heldFor += dt;
        if (state.heldFor + TIME_EPSILON >= this.def.maxHold) {
          state.fireNow = true;
        }
        return;
    }
  }

  canFire(): boolean {
    return this.state.phase === 'charged' && this.state.fireNow;
  }

  firesUnheld(): boolean {
    return this.canFire();
  }

  onFired(): void {
    this.state = { phase: 'recharging', left: this.def.rechargeSeconds };
    this.needsRelease = true;
  }

  traverseFactor(): number {
    const { phase } = this.state;
    return phase === 'charging' || phase === 'charged' ? this.def.traverseWhileCharging : 1;
  }

  describe(): LimiterStatus {
    const { state } = this;
    switch (state.phase) {
      case 'recharging':
        return {
          kind: 'release',
          phase: 'recharging',
          progress: 1 - state.left / this.def.rechargeSeconds,
        };
      case 'ready':
        return { kind: 'release', phase: 'ready', progress: 1 };
      case 'charging':
        return {
          kind: 'release',
          phase: 'charging',
          progress: Math.min(1, state.held / this.def.chargeSeconds),
        };
      case 'charged':
        return { kind: 'release', phase: 'charged', progress: 1 };
    }
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['recharging', 'ready', 'charging', 'charged'].indexOf(state.phase);
    const extra: Record<string, number> = {};
    if (state.phase === 'recharging') {
      extra.left = state.left;
    } else if (state.phase === 'charging') {
      extra.held = state.held;
    } else if (state.phase === 'charged') {
      extra.heldFor = state.heldFor;
      extra.fireNow = state.fireNow ? 1 : 0;
    }
    return { phase, needsRelease: this.needsRelease ? 1 : 0, ...extra };
  }
}
