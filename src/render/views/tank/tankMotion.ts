import type { SpinStatus } from '../../../sim/combat/limiters/FireLimiter';
import { lerp } from '../../../sim/core/scalar';

// Pure math for how a tank *looks* when it moves: tread scroll and hull pitch.
// Render-only (no sim effect), but unit-tested because the prototype got the
// tread signs wrong and these are easy to get backwards.

/** Each track's surface speed (u/s, positive = forward), from the sim's motion. */
export interface TreadSpeeds {
  readonly left: number;
  readonly right: number;
}

/**
 * How fast each track runs. Turning right (positive angular velocity, clockwise)
 * swings the left track round the outside, so it runs faster:
 *   left = forward + ω·d,  right = forward − ω·d   (d = half the track spacing).
 * Pivoting in place (forward 0) gives equal and opposite speeds.
 */
export function treadSpeeds(
  forwardSpeed: number,
  angularVelocity: number,
  halfTrackSpacing: number,
): TreadSpeeds {
  const swing = angularVelocity * halfTrackSpacing;
  return { left: forwardSpeed + swing, right: forwardSpeed - swing };
}

/**
 * 0..1: how much to blur a tread pattern so it can't strobe. A repeating
 * pattern that moves more than half its period per frame looks like it races,
 * freezes or runs backwards (the wagon-wheel effect that made the prototype's
 * treads look far too fast). Blur ramps in from a quarter period per frame and
 * is complete by 0.45, before the eye can be fooled.
 */
export function treadBlur(speed: number, frameSeconds: number, patternPeriod: number): number {
  const periodsPerFrame = (Math.abs(speed) * frameSeconds) / patternPeriod;
  return Math.min(1, Math.max(0, (periodsPerFrame - 0.25) / 0.2));
}

/** Hull pitch per unit of forward acceleration (rad per u/s²): full throttle ≈ 2°. Tuned down in play. */
const PITCH_PER_ACCELERATION = 0.002;
/** Never pitch more than this (rad, ≈ 3.4°): it's a heavy tank, not a car. */
const MAX_PITCH = 0.06;

/**
 * Where the hull wants to pitch for a given forward acceleration, as Babylon
 * `rotation.x` (positive = nose down). Speeding up tips the nose up; braking,
 * or accelerating backwards, dips it.
 */
export function pitchTarget(forwardAcceleration: number): number {
  const pitch = -forwardAcceleration * PITCH_PER_ACCELERATION;
  return Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch));
}

export interface SpringState {
  readonly angle: number;
  readonly velocity: number;
}

/**
 * Suspension feel: ~3 Hz, slightly under-damped (≈10% overshoot) so a gear
 * change gives a faint rock without bouncing. 0.35 felt too bouncy in play.
 */
const SPRING_FREQUENCY_HZ = 3;
const DAMPING_RATIO = 0.6;
/** Integrate in steps no longer than this, so a slow frame can't make the spring explode. */
const MAX_SPRING_STEP = 1 / 120;

/** Advances the pitch spring toward `target` by `frameSeconds` (semi-implicit Euler). */
export function stepPitchSpring(
  state: SpringState,
  target: number,
  frameSeconds: number,
): SpringState {
  const omega = 2 * Math.PI * SPRING_FREQUENCY_HZ;
  const stiffness = omega * omega;
  const damping = 2 * DAMPING_RATIO * omega;
  let { angle, velocity } = state;
  let remaining = Math.max(0, frameSeconds);
  while (remaining > 0) {
    const dt = Math.min(MAX_SPRING_STEP, remaining);
    velocity += (stiffness * (target - angle) - damping * velocity) * dt;
    angle += velocity * dt;
    remaining -= dt;
  }
  return { angle, velocity };
}

/**
 * How a hot barrel glows as heat rises (0..1), added to its emissive: stops
 * from no glow (the barrel's own color) through dull red, red-orange and
 * orange-yellow to yellow-hot at full heat (Brendan, 2026-12-13: gradual and
 * smooth both ways, no abrupt color changes). Between stops the color blends
 * linearly, so it never jumps; cooling runs back down the same ramp.
 */
const HEAT_GLOW_STOPS: readonly {
  readonly heat: number;
  readonly rgb: readonly [number, number, number];
}[] = [
  { heat: 0, rgb: [0, 0, 0] },
  { heat: 0.35, rgb: [0.42, 0.04, 0.02] },
  { heat: 0.6, rgb: [0.85, 0.22, 0.04] },
  { heat: 0.85, rgb: [1, 0.42, 0.06] },
  // Yellow-hot, not white (Brendan, twice): kept saturated, little blue, since
  // it adds to the lit steel and bloom; the steel dims as it heats (`heatDim`).
  { heat: 1, rgb: [1, 0.62, 0.12] },
];

export function heatGlow(heat: number): readonly [number, number, number] {
  const h = Math.min(1, Math.max(0, heat));
  for (let i = 1; i < HEAT_GLOW_STOPS.length; i++) {
    const below = HEAT_GLOW_STOPS[i - 1];
    const above = HEAT_GLOW_STOPS[i];
    if (below === undefined || above === undefined || h > above.heat) {
      continue;
    }
    const t = (h - below.heat) / (above.heat - below.heat);
    return [
      below.rgb[0] + (above.rgb[0] - below.rgb[0]) * t,
      below.rgb[1] + (above.rgb[1] - below.rgb[1]) * t,
      below.rgb[2] + (above.rgb[2] - below.rgb[2]) * t,
    ];
  }
  return [1, 0.62, 0.12];
}

/**
 * How much of a barrel's own lit steel color still shows at `heat` (0..1):
 * full when cold, a fifth at full heat, so the gray under the glow can't wash
 * it toward white.
 */
export function heatDim(heat: number): number {
  return 1 - 0.8 * Math.min(1, Math.max(0, heat));
}

/** The share of a barrel, from its base, that stays cold however hot the gun is. */
const COLD_BASE = 0.2;

/**
 * What share of a gun's heat reaches `place`, between a barrel's `base` and
 * `tip` (P61, Brendan: hottest at the tip, the base barely or not hot): 1 at
 * the tip, falling evenly. Below 0 means cold. Not clamped here, since it is
 * blended between a tube's two ends and must stay a straight line.
 */
export function heatAlong(place: number, base: number, tip: number): number {
  if (tip <= base) {
    return 1;
  }
  return ((place - base) / (tip - base) - COLD_BASE) / (1 - COLD_BASE);
}

/**
 * Barrels in the chain gun's cluster. Six look the same every 60°, so turning
 * more than 30° a frame would seem to stand still or run backwards; at full
 * spin (20 rounds/s, a barrel each) and 60 fps this is 20°.
 */
export const ROTARY_BARRELS = 6;

/**
 * The cluster's angle (rad) `alpha` of the way into this tick: the sim says
 * how many barrels have come to the top, and it fires once for each, so the
 * turning and the shots can't drift apart (P51).
 */
export function clusterAngle(spin: SpinStatus, alpha: number): number {
  const turned = lerp(spin.previousTurned, spin.turned, alpha);
  return ((turned % ROTARY_BARRELS) * 2 * Math.PI) / ROTARY_BARRELS;
}

/** Spin (0 … 1) where the chain gun's barrels start to blur, and how solid the blur gets at full. */
const SPIN_BLUR = { from: 0.45, strength: 0.8 };

/** How solid the spinning barrels' blur is: none while they can be told apart, most at full spin. */
export function spinBlur(spin: number): number {
  const ramp = Math.min(1, Math.max(0, (spin - SPIN_BLUR.from) / (1 - SPIN_BLUR.from)));
  return SPIN_BLUR.strength * ramp;
}
