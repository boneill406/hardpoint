import { clamp } from '../core/scalar';
import { Vec2 } from '../core/Vec2';

/** A box on the floor: centre, heading, and its size along its own x (width) and z (depth). */
export interface FloorBox {
  readonly center: Vec2;
  readonly heading: number;
  readonly width: number;
  readonly depth: number;
}

/**
 * Where a lobbed shot comes down (launchers): along `heading` from `origin`,
 * at the aim point's distance clamped to `minRange`–`maxRange` (the longest
 * range when there's no aim point).
 */
export function lobLanding(
  origin: Vec2,
  heading: number,
  aimPoint: Vec2 | undefined,
  minRange: number,
  maxRange: number,
): Vec2 {
  const distance =
    aimPoint === undefined ? maxRange : clamp(aimPoint.distanceTo(origin), minRange, maxRange);
  return origin.add(Vec2.fromHeading(heading).scale(distance));
}

/** `point` kept `margin` u inside a floor of ±`halfWidth` × ±`halfDepth`. */
export function insideFloor(
  point: Vec2,
  halfWidth: number,
  halfDepth: number,
  margin: number,
): Vec2 {
  return new Vec2(
    clamp(point.x, -halfWidth + margin, halfWidth - margin),
    clamp(point.z, -halfDepth + margin, halfDepth - margin),
  );
}

/**
 * If `point` is within `margin` of `box` (inside it, or touching), the nearest
 * point just outside it, `margin` clear; otherwise `point`. A grenade that
 * comes down on top of a crate drops off its nearest edge.
 */
export function outsideBox(point: Vec2, box: FloorBox, margin: number): Vec2 {
  const forward = Vec2.fromHeading(box.heading);
  const right = Vec2.fromHeading(box.heading + Math.PI / 2);
  const offset = point.sub(box.center);
  const x = offset.dot(right);
  const z = offset.dot(forward);
  const halfX = box.width / 2 + margin;
  const halfZ = box.depth / 2 + margin;
  const outX = halfX - Math.abs(x);
  const outZ = halfZ - Math.abs(z);
  if (outX <= 0 || outZ <= 0) {
    return point;
  }
  if (outX < outZ) {
    return box.center.add(right.scale(Math.sign(x || 1) * halfX)).add(forward.scale(z));
  }
  return box.center.add(right.scale(x)).add(forward.scale(Math.sign(z || 1) * halfZ));
}
