import type { ScreenXY } from './edgeArrow';

/**
 * A polyline cut where it first enters the circle of `radius` around
 * `center` (P11, Brendan: the aim line stops at the reticle's inner circle,
 * so it never runs across the reticle). Points before that are kept, then the
 * crossing point; a polyline starting inside is dropped. Pure, tested.
 */
export function clipToCircle(
  points: readonly ScreenXY[],
  center: ScreenXY,
  radius: number,
): ScreenXY[] {
  const inside = (point: ScreenXY): boolean =>
    Math.hypot(point.x - center.x, point.y - center.y) < radius;
  const first = points[0];
  if (first === undefined || inside(first)) {
    return [];
  }
  const out: ScreenXY[] = [first];
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1] ?? first;
    const to = points[i] ?? from;
    const entry = entryPoint(from, to, center, radius);
    if (entry !== undefined) {
      out.push(entry);
      return out;
    }
    out.push(to);
  }
  return out;
}

/** Where the segment from → to first enters the circle (from starting outside), if it does. */
function entryPoint(
  from: ScreenXY,
  to: ScreenXY,
  center: ScreenXY,
  radius: number,
): ScreenXY | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const fx = from.x - center.x;
  const fy = from.y - center.y;
  const a = dx * dx + dy * dy;
  if (a === 0) {
    return undefined;
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return undefined;
  }
  const t = (-b - Math.sqrt(discriminant)) / (2 * a);
  if (t < 0 || t > 1) {
    return undefined;
  }
  return { x: from.x + t * dx, y: from.y + t * dy };
}
