/** How the sentry's lamp warns it is running out (walker spike). */
export const SENTRY_LAMP = {
  /** Steady while more than this fraction of its life is left... */
  warnBelow: 0.25,
  /** ...then it blinks, from this rate (Hz)... */
  slowHz: 2,
  /** ...up to this one as it reaches zero. */
  fastHz: 7,
} as const;

/** The sentry unfolding as it's set down: from `from` of full size to full over `seconds`. */
export const SENTRY_DEPLOY = { from: 0.35, seconds: 0.3 } as const;

/**
 * 0 or 1: the sentry's status lamp. Lit steadily for most of its life; over
 * the last `warnBelow` of it the lamp blinks faster and faster, so you can
 * see it is about to shut down. `fraction` is the life left (1 … 0), `age`
 * seconds since it appeared (the blink's clock).
 */
export function sentryLamp(fraction: number, age: number): number {
  if (fraction > SENTRY_LAMP.warnBelow) {
    return 1;
  }
  const urgency = 1 - fraction / SENTRY_LAMP.warnBelow;
  const hz = SENTRY_LAMP.slowHz + (SENTRY_LAMP.fastHz - SENTRY_LAMP.slowHz) * urgency;
  return (age * hz) % 1 < 0.5 ? 1 : 0;
}

/** The sentry's size as it unfolds after `age` seconds: eases out from `SENTRY_DEPLOY.from` to 1 with a slight overshoot. */
export function deployScale(age: number): number {
  const t = Math.min(1, Math.max(0, age / SENTRY_DEPLOY.seconds));
  // Ease-out-back: overshoots by ~5% before settling, so it "plants".
  const back = 1.2;
  const eased = 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
  return SENTRY_DEPLOY.from + (1 - SENTRY_DEPLOY.from) * eased;
}
