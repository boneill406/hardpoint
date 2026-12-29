import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { HullDef } from '../vehicles/VehicleDef';

/** How far (u) from the spot asked for a vehicle may be put, looking for open ground. */
const SEARCH_RADIUS = 8;
/** Rings tried that far out, this far apart (u). */
const SEARCH_STEP = 0.5;
/** Spots tried round each ring. */
const SEARCH_SPOKES = 16;

/**
 * The nearest place to `at` where a vehicle of `hull` fits, facing `facing`:
 * rings outward until one has room, or undefined if none does `within` u.
 */
export function roomFor(
  hull: HullDef,
  at: Vec2,
  facing: Vec2,
  open: (point: Vec2) => boolean,
  within: number = SEARCH_RADIUS,
): Transform | undefined {
  for (let radius = 0; radius <= within; radius += SEARCH_STEP) {
    const spokes = radius === 0 ? 1 : SEARCH_SPOKES;
    for (let i = 0; i < spokes; i++) {
      const position = at.add(Vec2.fromHeading((i / spokes) * 2 * Math.PI).scale(radius));
      const toward = facing.sub(position);
      const heading = toward.length() > 1e-6 ? toward.heading() : 0;
      const transform = { position, heading };
      if (hullPoints(hull, transform).every(open)) {
        return transform;
      }
    }
  }
  return undefined;
}

/** The hull's corners, edge midpoints and center, placed at `transform`. */
export function hullPoints(hull: HullDef, transform: Transform): Vec2[] {
  const halfLength = hull.shape === 'circle' ? hull.width / 2 : hull.length / 2;
  const halfWidth = hull.width / 2;
  const forward = Vec2.fromHeading(transform.heading);
  const right = Vec2.fromHeading(transform.heading + Math.PI / 2);
  const points: Vec2[] = [];
  for (const along of [-halfLength, 0, halfLength]) {
    for (const across of [-halfWidth, 0, halfWidth]) {
      points.push(transform.position.add(forward.scale(along)).add(right.scale(across)));
    }
  }
  return points;
}
