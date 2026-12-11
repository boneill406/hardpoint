import type { PrimeLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting time in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'idle' }
  | { readonly phase: 'charging'; held: number }
  | { readonly phase: 'live'; firedLastTick: boolean };

/**
 * Charge, then sustain (walker spike, the laser; Brendan: "once it fires, it
 * FIRES"). Hold the trigger `seconds` to charge; from then on it fires every
 * tick while held, at full power. Let go and it stops; the next pull charges
 * again. Anything else that stops it firing for a tick (the reactor running
 * dry) also means charging again.
 */
export class PrimeLimiter implements FireLimiter {
  private state: State = { phase: 'idle' };

  constructor(private readonly def: PrimeLimiterDef) {}

  update(dt: number, triggerHeld: boolean): void {
    const { state } = this;
    if (!triggerHeld) {
      this.state = { phase: 'idle' };
      return;
    }
    switch (state.phase) {
      case 'idle':
        this.state = { phase: 'charging', held: 0 };
        this.charge(dt);
        return;
      case 'charging':
        this.charge(dt);
        return;
      case 'live':
        if (!state.firedLastTick) {
          this.state = { phase: 'charging', held: 0 };
          this.charge(dt);
          return;
        }
        state.firedLastTick = false;
        return;
    }
  }

  canFire(): boolean {
    return this.state.phase === 'live';
  }

  onFired(): void {
    if (this.state.phase === 'live') {
      this.state.firedLastTick = true;
    }
  }

  describe(): LimiterStatus {
    const { state } = this;
    const progress =
      state.phase === 'live' ? 1 : state.phase === 'charging' ? state.held / this.def.seconds : 0;
    return { kind: 'prime', phase: state.phase, progress: Math.min(1, progress) };
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['idle', 'charging', 'live'].indexOf(state.phase);
    if (state.phase === 'charging') {
      return { phase, held: state.held };
    }
    if (state.phase === 'live') {
      return { phase, firedLastTick: state.firedLastTick ? 1 : 0 };
    }
    return { phase };
  }

  /** One tick of holding while charging; charged, it goes live (and can fire this tick). */
  private charge(dt: number): void {
    if (this.state.phase !== 'charging') {
      return;
    }
    this.state.held += dt;
    if (this.state.held + TIME_EPSILON >= this.def.seconds) {
      // Live now; counts as having fired, so this tick's shot isn't required yet.
      this.state = { phase: 'live', firedLastTick: true };
    }
  }
}
