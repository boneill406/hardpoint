import type { VolleyLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting time in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'ready' }
  | { readonly phase: 'held' }
  | { readonly phase: 'firing'; left: number; wait: number }
  | { readonly phase: 'reloading'; left: number };

/**
 * Hold, then release the whole rack (walker spike, the swarm launcher). The
 * trigger is held for as long as you like (the launcher paints targets
 * meanwhile); letting go fires all `rounds`, `interval` apart, and then the
 * rack reloads in one go (`reloadSeconds`). While it reloads the trigger does
 * nothing. Its shots come with the trigger up, so it asks for them through
 * `firesUnheld`; a held trigger never fires it.
 */
export class VolleyLimiter implements FireLimiter {
  private state: State = { phase: 'ready' };

  constructor(private readonly def: VolleyLimiterDef) {}

  update(dt: number, triggerHeld: boolean): void {
    const { state } = this;
    switch (state.phase) {
      case 'reloading':
        state.left = Math.max(0, state.left - dt);
        if (state.left <= TIME_EPSILON) {
          this.state = { phase: triggerHeld ? 'held' : 'ready' };
        }
        return;
      case 'ready':
        if (triggerHeld) {
          this.state = { phase: 'held' };
        }
        return;
      case 'held':
        if (!triggerHeld) {
          this.state = { phase: 'firing', left: this.def.rounds, wait: 0 };
        }
        return;
      case 'firing':
        state.wait = Math.max(0, state.wait - dt);
        return;
    }
  }

  canFire(): boolean {
    const { state } = this;
    return state.phase === 'firing' && state.wait <= TIME_EPSILON;
  }

  firesUnheld(): boolean {
    return this.canFire();
  }

  onFired(): void {
    const { state } = this;
    if (state.phase !== 'firing') {
      return;
    }
    state.left -= 1;
    state.wait = this.def.interval;
    if (state.left <= 0) {
      this.state = { phase: 'reloading', left: this.def.reloadSeconds };
    }
  }

  describe(): LimiterStatus {
    const { state } = this;
    const { rounds } = this.def;
    switch (state.phase) {
      case 'ready':
      case 'held':
        return { kind: 'volley', phase: state.phase, loaded: rounds, rounds, reload: 1 };
      case 'firing':
        return { kind: 'volley', phase: 'firing', loaded: state.left, rounds, reload: 1 };
      case 'reloading':
        return {
          kind: 'volley',
          phase: 'reloading',
          loaded: 0,
          rounds,
          reload: 1 - state.left / this.def.reloadSeconds,
        };
    }
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['ready', 'held', 'firing', 'reloading'].indexOf(state.phase);
    if (state.phase === 'firing') {
      return { phase, left: state.left, wait: state.wait };
    }
    if (state.phase === 'reloading') {
      return { phase, left: state.left };
    }
    return { phase };
  }
}
