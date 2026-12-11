import type { VolleyLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Absorbs float error when counting time in whole ticks. */
const TIME_EPSILON = 1e-9;

type State =
  | { readonly phase: 'idle' }
  | { readonly phase: 'held' }
  | { readonly phase: 'firing'; left: number; wait: number; inGroup: number };

/**
 * Hold, then release the rack (walker spike, the swarm launcher). The trigger
 * is held for as long as you like (the launcher paints targets meanwhile);
 * letting go fires `groups` groups of `groupSize` (Brendan: one per painted
 * target, or one; `planGroups`, set by the simulation as the trigger is let
 * go), rounds `interval` apart and groups `groupGap` apart, as far as the
 * loaded rounds go. Each fired round
 * reloads on its own timer (`reloadSeconds`), like the rocket pod's (Brendan),
 * so a half-reloaded rack fires what it has. With nothing loaded the trigger
 * does nothing. Its shots come with the trigger up, so it asks for them
 * through `firesUnheld`; a held trigger never fires it.
 */
export class VolleyLimiter implements FireLimiter {
  private state: State = { phase: 'idle' };
  /** Seconds until each round is loaded again (0 = loaded), in fixed places. */
  private readonly reloads: number[];
  /** Groups the next release fires (`planGroups`); 1 unless told otherwise. */
  private groups = 1;

  constructor(private readonly def: VolleyLimiterDef) {
    this.reloads = Array<number>(def.rounds).fill(0);
  }

  /** How many groups the release about to happen fires (one per painted target; at least 1). */
  planGroups(groups: number): void {
    this.groups = Math.max(1, Math.floor(groups));
  }

  update(dt: number, triggerHeld: boolean): void {
    for (let i = 0; i < this.reloads.length; i++) {
      this.reloads[i] = Math.max(0, (this.reloads[i] ?? 0) - dt);
    }
    const { state } = this;
    switch (state.phase) {
      case 'idle':
        if (triggerHeld && this.loaded() > 0) {
          this.state = { phase: 'held' };
        }
        return;
      case 'held':
        if (!triggerHeld) {
          const rounds = Math.min(this.loaded(), this.groups * this.def.groupSize);
          this.state = { phase: 'firing', left: rounds, wait: 0, inGroup: 0 };
          this.groups = 1;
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
    state.inGroup += 1;
    if (state.inGroup >= this.def.groupSize) {
      state.inGroup = 0;
      state.wait = this.def.groupGap;
    } else {
      state.wait = this.def.interval;
    }
    if (state.left <= 0 || this.loaded() === 0) {
      this.state = { phase: 'idle' };
    }
  }

  describe(): LimiterStatus {
    return {
      kind: 'volley',
      phase: this.state.phase,
      loaded: this.loaded(),
      rounds: this.reloads.map((left) => 1 - left / this.def.reloadSeconds),
    };
  }

  snapshot(): Readonly<Record<string, number>> {
    const { state } = this;
    const phase = ['idle', 'held', 'firing'].indexOf(state.phase);
    const reloads = Object.fromEntries(this.reloads.map((left, i) => [`reload${i}`, left]));
    const extra: Record<string, number> =
      state.phase === 'firing'
        ? { left: state.left, wait: state.wait, inGroup: state.inGroup }
        : {};
    return { phase, groups: this.groups, ...reloads, ...extra };
  }

  private loaded(): number {
    return this.reloads.filter((left) => left <= TIME_EPSILON).length;
  }
}
