import { Vec2 } from '../sim/core/Vec2';

/** The floor's extent: ±halfWidth on x, ±halfDepth on z (the arena's walls' inner faces). */
export interface FloorBounds {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/**
 * Where the pad aims with nothing locked (P6, Brendan): `range` u out from
 * `from` along `direction`, stopped `margin` u inside the walls, so the
 * crosshair never sits past the arena. Only walls stop it, not cover or tanks
 * (the aim line shows those). `direction` need not be normalized.
 */
export function rangedAimPoint(
  from: Vec2,
  direction: Vec2,
  range: number,
  bounds: FloorBounds,
  margin = 0.5,
): Vec2 {
  const unit = direction.normalize();
  const limitX = bounds.halfWidth - margin;
  const limitZ = bounds.halfDepth - margin;
  let reach = range;
  reach = Math.min(reach, distanceToEdge(from.x, unit.x, limitX));
  reach = Math.min(reach, distanceToEdge(from.z, unit.z, limitZ));
  return from.add(unit.scale(Math.max(0, reach)));
}

/** How far along one axis (`along` per unit of travel) until `at` reaches ±`limit`. */
function distanceToEdge(at: number, along: number, limit: number): number {
  if (along > 1e-9) {
    return (limit - at) / along;
  }
  if (along < -1e-9) {
    return (-limit - at) / along;
  }
  return Number.POSITIVE_INFINITY;
}

/** A lobbed weapon's arc shape, from its `projectile.arc` def. */
export interface ArcShape {
  readonly launchHeight: number;
  readonly apex: number;
  readonly minRange: number;
  readonly maxRange: number;
}

/** One point of a drawn arc: where on the ground, and how high above it. */
export interface ArcPoint {
  readonly point: Vec2;
  readonly height: number;
}

/**
 * The dotted arc a lobbed weapon's aim line draws (P6): from `from` (its
 * muzzle, at `launchHeight`) to where it would land, the aim point held to
 * the weapon's range as the sim holds it, rising to `apex` midway. `samples`
 * + 1 points. A sketch of the flight, not its exact path.
 */
export function lobArc(from: Vec2, aim: Vec2, shape: ArcShape, samples = 16): ArcPoint[] {
  const offset = aim.sub(from);
  const length = offset.length();
  const reach = Math.min(shape.maxRange, Math.max(shape.minRange, length));
  const direction = length > 1e-9 ? offset.scale(1 / length) : new Vec2(0, 1);
  const landing = from.add(direction.scale(reach));
  const points: ArcPoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const height =
      shape.launchHeight * (1 - t) + 4 * (shape.apex - shape.launchHeight / 2) * t * (1 - t);
    points.push({ point: from.lerp(landing, t), height: Math.max(0, height) });
  }
  return points;
}
