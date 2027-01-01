import { clamp } from '../core/scalar';
import { Vec2 } from '../core/Vec2';

/** A box on the floor: center, heading, and its size along its own x (width) and z (depth). */
export interface FloorBox {
  readonly center: Vec2;
  readonly heading: number;
  readonly width: number;
  readonly depth: number;
}

/** Cover a lobbed shot must clear: its footprint and how tall it stands (u). */
export interface TallBox extends FloorBox {
  readonly height: number;
}

/** A lobbed shot's arc (`projectile.arc`), as the height check needs it. */
export interface ArcShape {
  /** Height it leaves the tube at (u). */
  readonly launchHeight: number;
  /** Height it comes down to: its own radius, resting on the floor (u). */
  readonly landHeight: number;
  /** Extra height at the middle of the flight (u). */
  readonly apex: number;
}

/** Where a lobbed shot was stopped by cover: how far along its path, and the face it came down against. */
export interface BoxHit {
  readonly fraction: number;
  readonly normal: Vec2;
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
 * The arc's height (u) at `t` (0 … 1) through the flight: a straight line from
 * the tube down to the floor, plus a parabola peaking at `apex` halfway. The
 * render layer draws the same curve.
 */
export function arcHeight(arc: ArcShape, t: number): number {
  return arc.launchHeight + (arc.landHeight - arc.launchHeight) * t + arc.apex * 4 * t * (1 - t);
}

/** What of a lobbed shot's `projectile.arc` says how long it flies. */
export interface FlightArc {
  readonly minRange: number;
  readonly maxRange: number;
  readonly flightTime: number;
  readonly flightTimeAtMax?: number;
}

/** Seconds a lobbed shot is in the air to `range`: `flightTime` at the shortest, growing to `flightTimeAtMax`. */
export function lobFlightTime(arc: FlightArc, range: number): number {
  const { minRange, maxRange, flightTime } = arc;
  const reach = maxRange > minRange ? clamp((range - minRange) / (maxRange - minRange), 0, 1) : 0;
  return flightTime + ((arc.flightTimeAtMax ?? flightTime) - flightTime) * reach;
}

/** How high a lobbed shot's arc peaks (u) at `range`: `apex` at the shortest, growing to `apexAtMax`. */
export function lobApex(
  arc: {
    readonly minRange: number;
    readonly maxRange: number;
    readonly apex: number;
    readonly apexAtMax?: number;
  },
  range: number,
): number {
  const reach =
    arc.maxRange > arc.minRange ? (range - arc.minRange) / (arc.maxRange - arc.minRange) : 0;
  return arc.apex + ((arc.apexAtMax ?? arc.apex) - arc.apex) * reach;
}

/**
 * The first cover that stops a lobbed shot flying `from` → `to`, if any. A
 * box stops it where the path enters it (grown by `margin`) when the arc is
 * lower than the box's top anywhere over it (the arc is highest in between,
 * so checking where it enters and leaves is enough), or when it would come
 * down inside it. A shot that starts inside one (a barrel pressed against a
 * pillar) is stopped at once.
 */
export function firstBlockingBox(
  from: Vec2,
  to: Vec2,
  boxes: readonly TallBox[],
  arc: ArcShape,
  margin: number,
): BoxHit | undefined {
  let first: BoxHit | undefined;
  for (const box of boxes) {
    const span = pathThroughBox(from, to, box, margin);
    if (span === undefined) {
      continue;
    }
    const top = box.height + margin;
    const blocks =
      span.exit >= 1 || arcHeight(arc, span.enter) < top || arcHeight(arc, span.exit) < top;
    if (blocks && (first === undefined || span.enter < first.fraction)) {
      first = { fraction: span.enter, normal: span.normal };
    }
  }
  return first;
}

/**
 * Where the straight path `from` → `to` is inside `box` grown by `margin`, as
 * fractions along it (slab test in the box's own frame), with the outward
 * normal of the face it enters by; undefined if it misses. A path starting
 * inside enters at 0, by the face nearest its start.
 */
function pathThroughBox(
  from: Vec2,
  to: Vec2,
  box: FloorBox,
  margin: number,
): { enter: number; exit: number; normal: Vec2 } | undefined {
  const forward = Vec2.fromHeading(box.heading);
  const right = Vec2.fromHeading(box.heading + Math.PI / 2);
  const start = from.sub(box.center);
  const path = to.sub(from);
  const axes = [
    { axis: right, half: box.width / 2 + margin },
    { axis: forward, half: box.depth / 2 + margin },
  ];
  let enter = 0;
  let exit = 1;
  let normal: Vec2 | undefined;
  for (const { axis, half } of axes) {
    const p = start.dot(axis);
    const d = path.dot(axis);
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > half) {
        return undefined;
      }
      continue;
    }
    const near = (-Math.sign(d) * half - p) / d;
    const far = (Math.sign(d) * half - p) / d;
    if (near > enter) {
      enter = near;
      normal = axis.scale(-Math.sign(d));
    }
    exit = Math.min(exit, far);
    if (enter > exit) {
      return undefined;
    }
  }
  return { enter, exit, normal: normal ?? nearestFace(start, axes) };
}

/** The outward normal of the face nearest a point inside the box (`offset` from its center). */
function nearestFace(offset: Vec2, axes: readonly { axis: Vec2; half: number }[]): Vec2 {
  let best = { gap: Number.POSITIVE_INFINITY, normal: Vec2.ZERO };
  for (const { axis, half } of axes) {
    const p = offset.dot(axis);
    const gap = half - Math.abs(p);
    if (gap < best.gap) {
      best = { gap, normal: axis.scale(p >= 0 ? 1 : -1) };
    }
  }
  return best.normal;
}
