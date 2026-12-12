/** How the sentry's lamp warns it is running out (walker spike). */
export const SENTRY_LAMP = {
  /** Steady while more than this fraction of its life is left (the last 5 s of 20)... */
  warnBelow: 0.25,
  /** ...then it blinks, from this rate (Hz)... */
  slowHz: 1.5,
  /** ...speeding up evenly to this one as it reaches zero. */
  fastHz: 6,
} as const;

/**
 * The sentry's status lamp (walker spike): lit steadily for most of its life;
 * over the last `warnBelow` it blinks, on and off in even halves, faster and
 * faster toward the end. The blink keeps its own phase and advances it by the
 * current rate each frame, so speeding up never makes it skip or stutter
 * (Brendan: the first version, rate × age, jumped about). Pure: no Babylon.
 */
export class SentryLamp {
  /** Blinks done so far (0 … ∞); lit in the first half of each. */
  private phase = 0;

  /** The blink rate now (Hz), or 0 while it's steady. */
  static rate(fraction: number): number {
    if (fraction > SENTRY_LAMP.warnBelow) {
      return 0;
    }
    const urgency = 1 - Math.max(0, fraction) / SENTRY_LAMP.warnBelow;
    return SENTRY_LAMP.slowHz + (SENTRY_LAMP.fastHz - SENTRY_LAMP.slowHz) * urgency;
  }

  /** Advances by `seconds` with `fraction` of its life left; true if the lamp is lit. */
  update(fraction: number, seconds: number): boolean {
    const hz = SentryLamp.rate(fraction);
    if (hz === 0) {
      this.phase = 0;
      return true;
    }
    this.phase += hz * seconds;
    return this.phase % 1 < 0.5;
  }
}
