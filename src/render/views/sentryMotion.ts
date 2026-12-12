/**
 * The sentry's legs and unfold (walker spike; Brendan: it lands folded, the
 * legs swing down to prop it up, then the turret rises and the lamp lights).
 * Lengths in u, angles in radians from straight down.
 */
export const SENTRY_LEGS = {
  /** Where each leg hinges: this far out from the hub's center, at `standHeight` when standing. */
  hingeOut: 0.12,
  standHeight: 0.5,
  /** Feet this far out from the center when standing, `footHeight` up (the pad's thickness). */
  footOut: 0.48,
  footHeight: 0.05,
  /** Folded up along the body. */
  foldedAngle: (160 * Math.PI) / 180,
  /** The hinge height while it rests folded on the ground. */
  restHeight: 0.1,
  /** How far above its resting height it's dropped from. */
  dropHeight: 0.5,
  /** How far the turret sits sunk into the hub until it rises. */
  turretSink: 0.12,
} as const;

/** Each leg's length, from the standing pose. */
export const LEG_LENGTH = Math.hypot(
  SENTRY_LEGS.footOut - SENTRY_LEGS.hingeOut,
  SENTRY_LEGS.standHeight - SENTRY_LEGS.footHeight,
);

/** The leg angle when standing. */
export const STANDING_ANGLE = Math.atan2(
  SENTRY_LEGS.footOut - SENTRY_LEGS.hingeOut,
  SENTRY_LEGS.standHeight - SENTRY_LEGS.footHeight,
);

/** Phases of the unfold, as fractions of the sim's setup time. */
const PHASES = { landed: 0.2, legsDown: 0.75, lampOn: 0.9 } as const;

/** One frame of the unfold. */
export interface SentryPose {
  /** Hinge height (u): the whole body rides on it. */
  readonly hingeHeight: number;
  /** Leg angle from straight down (rad). */
  readonly legAngle: number;
  /** Turret offset (u, ≤ 0): sunk until it rises. */
  readonly turretOffset: number;
  readonly lampOn: boolean;
}

/**
 * The sentry's pose at `progress` (0 … 1) through its setup time: it drops
 * folded onto the ground (0–20%), the legs swing down and out, pushing the
 * body up once the feet touch (20–75%), then the turret rises (75–100%) and
 * the lamp lights (90%). At 1 it stands exactly as built. Pure.
 */
export function sentryPose(progress: number): SentryPose {
  const p = Math.min(1, Math.max(0, progress));
  const { restHeight, dropHeight, foldedAngle, footHeight, turretSink } = SENTRY_LEGS;
  if (p < PHASES.landed) {
    const fall = p / PHASES.landed;
    return {
      hingeHeight: restHeight + dropHeight * (1 - fall * fall),
      legAngle: foldedAngle,
      turretOffset: -turretSink,
      lampOn: false,
    };
  }
  const swing = smoothstep((p - PHASES.landed) / (PHASES.legsDown - PHASES.landed));
  const legAngle = foldedAngle + (STANDING_ANGLE - foldedAngle) * swing;
  const rise = smoothstep((p - PHASES.legsDown) / (1 - PHASES.legsDown));
  return {
    // Resting on the ground until the swinging feet reach it and lift the body.
    hingeHeight: Math.max(restHeight, LEG_LENGTH * Math.cos(legAngle) + footHeight),
    legAngle,
    turretOffset: -turretSink * (1 - rise),
    lampOn: p >= PHASES.lampOn,
  };
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
