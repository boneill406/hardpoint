/**
 * How a barricade stands up (walker spike): its panels lie flat toward the
 * tank and swing up on their floor hinges one after another, each over
 * `swingSeconds`, the next starting `staggerSeconds` later; they ease out
 * with a small overshoot so they land with a clank. Pure, so it's tested.
 */
export const BARRICADE_RAISE = {
  swingSeconds: 0.28,
  staggerSeconds: 0.07,
  /** How far past upright a panel swings before settling (0..1 of the swing). */
  overshoot: 0.06,
} as const;

/**
 * How far up panel `index` has swung `age` s after the barricade was placed:
 * 0 flat, 1 upright (a little over 1 while it overshoots).
 */
export function panelRaise(age: number, index: number): number {
  const { swingSeconds, staggerSeconds, overshoot } = BARRICADE_RAISE;
  const t = (age - index * staggerSeconds) / swingSeconds;
  if (t <= 0) {
    return 0;
  }
  if (t >= 1) {
    return 1;
  }
  // Ease out, then a sine bump that peaks past upright and ends at exactly 1.
  const eased = 1 - (1 - t) ** 3;
  return eased + overshoot * Math.sin(Math.PI * t) * t;
}

/** When the last of `panels` panels is upright (s). */
export function raiseSeconds(panels: number): number {
  return (panels - 1) * BARRICADE_RAISE.staggerSeconds + BARRICADE_RAISE.swingSeconds;
}

/**
 * How worn a barricade looks at `healthFraction` (0..1): 0 fresh, 1 about to
 * go. It darkens and scorches as it loses health, so you can read how much
 * cover is left without the debug health bars.
 */
export function barricadeWear(healthFraction: number): number {
  return 1 - Math.min(1, Math.max(0, healthFraction));
}
