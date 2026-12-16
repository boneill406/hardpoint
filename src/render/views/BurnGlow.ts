import { TANK_FIRE } from '../vfx/effects';

/** Two slow waves that never line up, so the flicker doesn't pulse (rad/s). */
const WAVES = [13, 7.3] as const;

/**
 * How strongly a vehicle on fire glows like an ember (P49): 0 when it isn't
 * burning, easing in and out, and flickering in between. Pure view state.
 */
export class BurnGlow {
  private shown = 0;
  private age = 0;

  /** One frame; the glow to show now, 0 … 1. */
  update(burning: boolean, seconds: number): number {
    const { fade, flicker } = TANK_FIRE.ember;
    const step = seconds / fade;
    this.shown = Math.min(1, Math.max(0, this.shown + (burning ? step : -step)));
    this.age = this.shown === 0 ? 0 : this.age + seconds;
    const wave = (Math.sin(this.age * WAVES[0]) + Math.sin(this.age * WAVES[1])) / 4 + 0.5;
    return this.shown * (1 - flicker * wave);
  }
}
