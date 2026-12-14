import type { ScreenXY } from './edgeArrow';
import type { GaugeSide } from './crosshairGauges';

/**
 * The split ring's shape (P7, P7d). Angles are in degrees on screen: 0 =
 * right, 90 = down (y grows down), so they turn clockwise. Distances in px.
 * Brendan (P7d): every gap around the slashes is the same `gap`: arc end →
 * slash, slash → nearest mine, mine → mine; nothing touches a slash.
 */
export const RING = {
  radius: 13,
  /** Each side arc's span (Brendan: start at 110°, adjust from there); top and bottom gaps are equal. */
  span: 110,
  /** Half the arcs' visible stroke (2.2 px). */
  arcHalfWidth: 1.1,
  /** The one spacing between neighbouring pieces around the slashes (solved so mine → mine matches, P7d). */
  gap: 2.76,
  /** The slashes: each arc's bottom end continued outward as a short diagonal stroke (Brendan's pick). */
  slash: { halfWidth: 0.6, length: 4 },
  /** Every pip: fill radius and outline width, so its visible radius is `pipRadius + pipStroke / 2`. */
  pipRadius: 1.5,
  pipStroke: 0.8,
  /** A side's pips (magazines) sit on this ring, this far apart (P7b spacing, a touch tighter so six fit). */
  sidePipRing: 19,
  sidePipSpacing: 6.2,
} as const;

/** A pip's visible radius: fill plus half its outline. */
export const PIP_VISIBLE = RING.pipRadius + RING.pipStroke / 2;

/** A side's arc as [bottom end, top end] in screen degrees: gauges fill from the bottom up. */
export function sideSpan(side: GaugeSide): readonly [number, number] {
  const half = RING.span / 2;
  switch (side) {
    case 'right':
      return [half, -half];
    case 'left':
      return [180 - half, 180 + half];
    case 'bottom':
      // The gap under the ring, left to right, from one arc's bottom end to the other's.
      return [180 - half, half];
  }
}

/** The slashes: angles (left, right; the arcs' bottom ends) and their inner and outer radii. */
export function slashes(): {
  readonly angles: readonly [number, number];
  readonly inner: number;
  readonly outer: number;
} {
  const inner = RING.radius + RING.arcHalfWidth + RING.gap + RING.slash.halfWidth;
  const [left, right] = sideSpan('bottom');
  return { angles: [left, right], inner, outer: inner + RING.slash.length };
}

/** The point at `degrees` on a circle of `radius` around `center`. */
export function pointAt(center: ScreenXY, radius: number, degrees: number): ScreenXY {
  const radians = (degrees * Math.PI) / 180;
  return { x: center.x + radius * Math.cos(radians), y: center.y + radius * Math.sin(radians) };
}

/** An SVG path along the circle from `from` to `to` degrees (either way round, under 360°). */
export function arcPath(center: ScreenXY, radius: number, from: number, to: number): string {
  const start = pointAt(center, radius, from);
  const end = pointAt(center, radius, to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  const sweep = to > from ? 1 : 0;
  return `M ${fixed(start.x)} ${fixed(start.y)} A ${radius} ${radius} 0 ${large} ${sweep} ${fixed(end.x)} ${fixed(end.y)}`;
}

/** The angle `fraction` (0 … 1) of the way along a span. */
export function along(span: readonly [number, number], fraction: number): number {
  return span[0] + (span[1] - span[0]) * fraction;
}

/** Where one pip sits: its angle (screen degrees) and distance from the center (px). */
export interface PipSpot {
  readonly angle: number;
  readonly radius: number;
}

/**
 * Where `count` pips sit (P7d). Utility pips: under the ring's bottom gap,
 * level with the slashes' middles, `gap` apart and centered, so with three
 * the slash → mine gap matches too. A side's pips (magazines): on the side
 * pip ring, the bottom one `gap` clear of its slash, the rest going up the
 * side. In order from the bottom end (for the bottom, left to right).
 */
export function pipLayout(side: GaugeSide, count: number): PipSpot[] {
  if (count <= 0) {
    return [];
  }
  if (side === 'bottom') {
    const { inner, outer } = slashes();
    const radius = (inner + outer) / 2;
    const step = -degrees((2 * PIP_VISIBLE + RING.gap) / radius);
    const first = 90 - (step * (count - 1)) / 2;
    return Array.from({ length: count }, (_, i) => ({ angle: first + step * i, radius }));
  }
  const radius = RING.sidePipRing;
  const [bottom, top] = sideSpan(side);
  const direction = Math.sign(top - bottom);
  // Clear of the slash (radial at the arc's bottom end) by `gap`, measured square to it.
  const clear = degrees(Math.asin((RING.slash.halfWidth + RING.gap + PIP_VISIBLE) / radius));
  const step = degrees(RING.sidePipSpacing / radius);
  const first = bottom + direction * clear;
  return Array.from({ length: count }, (_, i) => ({ angle: first + direction * step * i, radius }));
}

/** How many pips fit along a side before running past its arc's top end (a degree of slack). */
export function pipsThatFit(side: GaugeSide): number {
  if (side === 'bottom') {
    return 3;
  }
  const spots = pipLayout(side, 12);
  const [, top] = sideSpan(side);
  const past = (angle: number): boolean => (side === 'right' ? angle < top - 1 : angle > top + 1);
  const firstPast = spots.findIndex((spot) => past(spot.angle));
  return firstPast === -1 ? spots.length : firstPast;
}

/**
 * A side arc cut into `count` equal segments with `gap` px between them (the
 * swarm: one per salvo, Brendan P7d), as [from, to] spans from the bottom up.
 * Drawn with square ends, so the gap is what you see.
 */
export function segmentSpans(side: GaugeSide, count: number): [number, number][] {
  if (count <= 0) {
    return [];
  }
  const [bottom, top] = sideSpan(side);
  const direction = Math.sign(top - bottom);
  const gapDegrees = degrees(RING.gap / RING.radius);
  const length = (Math.abs(top - bottom) - gapDegrees * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const from = bottom + direction * i * (length + gapDegrees);
    return [from, from + direction * length];
  });
}

function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

function fixed(value: number): string {
  return value.toFixed(2);
}
