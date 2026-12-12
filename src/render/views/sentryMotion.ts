/** The sentry unfolding as it's set down: from `from` of full size to full over `seconds`. */
export const SENTRY_DEPLOY = { from: 0.35, seconds: 0.3 } as const;

/** The sentry's size as it unfolds after `age` seconds: eases out from `SENTRY_DEPLOY.from` to 1 with a slight overshoot. */
export function deployScale(age: number): number {
  const t = Math.min(1, Math.max(0, age / SENTRY_DEPLOY.seconds));
  // Ease-out-back: overshoots by ~5% before settling, so it "plants".
  const back = 1.2;
  const eased = 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
  return SENTRY_DEPLOY.from + (1 - SENTRY_DEPLOY.from) * eased;
}
