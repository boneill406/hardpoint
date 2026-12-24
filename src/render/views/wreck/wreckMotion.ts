import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { DeathDegree } from './deathDegree';

/**
 * How a wreck moves as it dies (wrecks plan W3b): its hull hops on the blast
 * and comes down, and what it throws off flies in the corpses' physics.
 */
export const WRECK_MOTION = {
  /** How high (u) the hull hops on the blast. */
  hop: { knockedOut: 0, brewedUp: 0.07, blownApart: 0.2 } satisfies Record<DeathDegree, number>,
  /** It tips this far (rad) a u of hop, its far side from the blast lifting most. */
  tip: 0.9,
  /** Of its speed coming down, this much it bounces back up with, once. */
  bounce: 0.25,
  /** Gravity (u/s²) for the hop; the physics' own, so the hull and its parts fall alike. */
  gravity: 9.8,
  /** A thrown turret goes up at this speed (u/s); torn-off pieces at `debrisRise`, ± half. */
  turretRise: 4.2,
  debrisRise: 4.5,
  /** Pieces fly from this far above the deck (u), so they start clear of the hull's box. */
  clearance: 0.04,
  /** Seconds at most a part moves; still moving then, it stops where it is. */
  most: 8,
  /**
   * Seconds a turret left on takes to come round from where the live one
   * pointed to where the wreck's lies (Brendan: it "jerks to a new position"):
   * a dying traverse, slow; jumped by a blast, quick.
   */
  turretSettle: { knockedOut: 0.6, brewedUp: 0.3, blownApart: 0.3 } satisfies Record<
    DeathDegree,
    number
  >,
} as const;

/** How far (0 … 1, easing out) a turret left on has come round `seconds` after it died. */
export function turretSettle(degree: DeathDegree, seconds: number): number {
  const t = Math.min(1, Math.max(0, seconds / WRECK_MOTION.turretSettle[degree]));
  return 1 - (1 - t) ** 3;
}

/** The hull's hop at `seconds` after it died: how high (u) and how far it tips (rad). */
export function hullJolt(degree: DeathDegree, seconds: number): { lift: number; tip: number } {
  const lift = hopHeight(WRECK_MOTION.hop[degree], seconds);
  return { lift, tip: lift * WRECK_MOTION.tip };
}

/**
 * The hull's pose (its bone's, in the wreck's frame) `seconds` after it
 * died: lifted, and tipped about its bottom edge on the blast's side, `reach`
 * u from its middle, so its far side (`away`, the way the blast pushed it,
 * unit x and z) comes up most and the near one never dips into the floor.
 */
export function hullPose(
  degree: DeathDegree,
  seconds: number,
  away: readonly [number, number],
  reach: number,
): Matrix {
  const { lift, tip } = hullJolt(degree, seconds);
  const [x, z] = away;
  const edge = new Vector3(-x * reach, 0, -z * reach);
  const axis = new Vector3(-z, 0, x);
  const turn = Matrix.Identity();
  Quaternion.RotationAxis(axis, tip).toRotationMatrix(turn);
  return Matrix.Translation(-edge.x, 0, -edge.z)
    .multiply(turn)
    .multiply(Matrix.Translation(edge.x, lift, edge.z));
}

/** Up and down once from `height`, then a small bounce, then still. */
function hopHeight(height: number, seconds: number): number {
  if (height <= 0 || seconds <= 0) {
    return 0;
  }
  const { gravity, bounce } = WRECK_MOTION;
  const rise = Math.sqrt(2 * gravity * height);
  const first = (2 * rise) / gravity;
  if (seconds < first) {
    return arc(rise, seconds);
  }
  const again = rise * bounce;
  const t = seconds - first;
  return t < (2 * again) / gravity ? arc(again, t) : 0;
}

function arc(rise: number, t: number): number {
  return Math.max(0, rise * t - (WRECK_MOTION.gravity * t * t) / 2);
}
