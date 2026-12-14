/**
 * How long an enemy's health bar shows after a hit (P5, Brendan: a thin bar
 * for ~2 s after each hit, no always-on bars): fully shown for `hold` s, then
 * faded out over `fade` s. Each new hit starts it again.
 */
export const BRIEF_BAR = { hold: 1.6, fade: 0.4 } as const;

/** The bar's alpha (0..1) `sinceHit` s after the last hit. */
export function briefBarAlpha(sinceHit: number): number {
  if (sinceHit <= BRIEF_BAR.hold) {
    return 1;
  }
  return Math.max(0, 1 - (sinceHit - BRIEF_BAR.hold) / BRIEF_BAR.fade);
}
