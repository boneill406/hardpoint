import { Vec2 } from '../../../sim/core/Vec2';

/** True if a circle of `radius` at `point` is on the floor and touches no wall or prop. */
export type OpenGround = (point: Vec2, radius: number) => boolean;

/** How far a blown-off turret may land (wrecks plan W3: "up to about 3 u away"). */
export const TURRET_LANDING = {
  /** Gaps (u) beyond the hull's reach tried in turn, nearest first. */
  gaps: [0.25, 0.8, 1.4],
  /** Turns (rad) off the way the blast threw it, tried in turn. */
  turns: [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, Math.PI],
} as const;

/**
 * Where a turret thrown off by a blast comes down: away from where the hull
 * was struck (`away`, from the hit toward the hull's center), at the first
 * spot clear of walls and props, near before far, straight before off to one
 * side. Undefined if there is none; it then stays on the hull, off its ring.
 * `reach`: the hull's half-diagonal, so the turret lands beside it, not on it.
 */
export function turretLanding(
  center: Vec2,
  away: Vec2,
  radius: number,
  reach: number,
  open: OpenGround,
): Vec2 | undefined {
  const ahead = away.length() > 1e-6 ? away.normalize() : new Vec2(0, 1);
  const heading = ahead.heading();
  for (const gap of TURRET_LANDING.gaps) {
    for (const turn of TURRET_LANDING.turns) {
      const spot = center.add(Vec2.fromHeading(heading + turn).scale(reach + radius + gap));
      if (open(spot, radius)) {
        return spot;
      }
    }
  }
  return undefined;
}
