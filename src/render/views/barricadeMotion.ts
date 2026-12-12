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

/** How a barricade shows its damage at one wear stage (walker spike). */
export interface WearLook {
  /** Steel toward scorched (0..1). */
  readonly tint: number;
  /** The stripe toward scorched (0..1). */
  readonly stripeTint: number;
  /** Each panel's lean back toward the tank (rad), knocked askew by hits. */
  readonly lean: readonly number[];
  /** Each panel's twist about its upright (rad). */
  readonly twist: readonly number[];
  /** Smoke wisps a second, rising off it. */
  readonly smokePerSecond: number;
  /** Spits of sparks a second. */
  readonly sparksPerSecond: number;
}

const DEG = Math.PI / 180;

/**
 * Wear in clear steps, not a smooth fade (Brendan: a gradual darkening didn't
 * read). Fresh above 2/3 health, battered above 1/3, wrecked below; each drop
 * is marked by a burst of sparks and grit (`Renderer`).
 */
export const BARRICADE_WEAR: readonly WearLook[] = [
  {
    tint: 0,
    stripeTint: 0,
    lean: [0, 0, 0],
    twist: [0, 0, 0],
    smokePerSecond: 0,
    sparksPerSecond: 0,
  },
  {
    tint: 0.45,
    stripeTint: 0.35,
    lean: [6 * DEG, -2 * DEG, 9 * DEG],
    twist: [3 * DEG, -4 * DEG, 0],
    smokePerSecond: 2,
    sparksPerSecond: 0,
  },
  {
    tint: 0.8,
    stripeTint: 0.75,
    lean: [14 * DEG, 5 * DEG, 22 * DEG],
    twist: [7 * DEG, -9 * DEG, 5 * DEG],
    smokePerSecond: 5,
    sparksPerSecond: 1.2,
  },
];

/** Health fractions below which each next stage starts. */
const STAGE_BELOW = [2 / 3, 1 / 3] as const;

/** Which wear stage (index into `BARRICADE_WEAR`) a barricade is at, by `healthFraction` (0..1). */
export function wearStage(healthFraction: number): number {
  return STAGE_BELOW.filter((below) => healthFraction < below).length;
}
