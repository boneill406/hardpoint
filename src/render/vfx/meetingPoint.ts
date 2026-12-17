import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';

/** A hull on the floor: where it is, and its size (u). */
export interface Footprint {
  readonly transform: Transform;
  readonly def: { readonly hull: { readonly length: number; readonly width: number } };
}

/**
 * About where two touching hulls meet (P62): half way between the point of
 * each nearest the other's middle. The sim reports who collided and how hard,
 * not where, and sparks don't need better than this.
 */
export function meetingPoint(a: Footprint, b: Footprint): Vec2 {
  return nearestOn(a, b.transform.position).add(nearestOn(b, a.transform.position)).scale(0.5);
}

function nearestOn({ transform, def }: Footprint, point: Vec2): Vec2 {
  const { position, heading } = transform;
  const forward = Vec2.fromHeading(heading);
  const right = Vec2.fromHeading(heading + Math.PI / 2);
  const away = point.sub(position);
  const clamp = (value: number, size: number): number =>
    Math.max(-size / 2, Math.min(size / 2, value));
  return position
    .add(forward.scale(clamp(away.dot(forward), def.hull.length)))
    .add(right.scale(clamp(away.dot(right), def.hull.width)));
}
