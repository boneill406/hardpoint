import type { ScreenXY } from './edgeArrow';
import type { GaugeSide } from './crosshairGauges';

/**
 * The split ring's shape (P7): its radius (px), and how much of it each side's
 * arc spans (Brendan: start at 110°, adjust from there). Angles are in degrees
 * on screen: 0 = right, 90 = down (y grows down), so they turn clockwise.
 */
export const RING = {
  radius: 13,
  span: 110,
  /** Both side arcs are raised this much (degrees), widening the bottom gap for the utility pips (P7c). */
  lift: 6,
  /** A side's pips (magazines) sit on their own ring just outside its arc, so they never cover it (P7b). */
  pipRing: 19,
  pipRadius: 1.7,
  /** Pip centers at least this far apart along their ring (px), so they never touch (P7b). */
  pipSpacing: 6.5,
  /**
   * Utility pips sit just under the ring in its bottom gap, smaller and closer
   * than a side's, so it isn't bottom-heavy (P7c). The gap is too narrow for
   * them on the ring itself, once the arcs' rounded ends take their room.
   */
  bottomPipRing: 17,
  bottomPipRadius: 1.5,
  bottomPipSpacing: 5.6,
  /**
   * Separators (P7c): short diagonal strokes `inset`° inside the bottom gap's
   * ends, from `inner` to `outer` px out, clear of the arcs' ends and the pips.
   */
  separator: { inset: 5, inner: 16, outer: 20 },
  /** Ticks (the swarm's 18 rounds, P7c): short radial strokes from this radius to that. */
  tick: { inner: 17, outer: 21 },
} as const;

/** A side's arc as [bottom end, top end] in screen degrees: gauges fill from the bottom up. */
export function sideSpan(side: GaugeSide): readonly [number, number] {
  const half = RING.span / 2;
  const { lift } = RING;
  switch (side) {
    case 'right':
      return [half - lift, -half - lift];
    case 'left':
      return [180 - half + lift, 180 + half + lift];
    case 'bottom': {
      // The gap under the ring, left to right: between the separators at its ends.
      const gap = 180 - RING.span;
      return [90 + gap / 2 + lift, 90 - gap / 2 - lift];
    }
  }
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
 * Where `count` pips sit for a side, in one row, centered in its span, in
 * order from the span's bottom end (for the bottom, left to right). A side's
 * pips sit on the pip ring outside its arc; the utility's just under the
 * ring's bottom gap, smaller and closer (P7c). Callers keep counts that fit (a
 * side's six; more become ticks).
 */
export function pipLayout(side: GaugeSide, count: number): PipSpot[] {
  if (count <= 0) {
    return [];
  }
  const [from, to] = sideSpan(side);
  const bottom = side === 'bottom';
  const radius = bottom ? RING.bottomPipRing : RING.pipRing;
  const spacing = bottom ? RING.bottomPipSpacing : RING.pipSpacing;
  const step = Math.sign(to - from) * (spacing / radius) * (180 / Math.PI);
  const middle = (from + to) / 2;
  const first = middle - (step * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => ({ angle: first + step * i, radius }));
}

/** How many pips fit in one row on a side (more rounds are drawn as ticks, P7c). */
export function pipsThatFit(side: GaugeSide): number {
  const [from, to] = sideSpan(side);
  const bottom = side === 'bottom';
  const radius = bottom ? RING.bottomPipRing : RING.pipRing;
  const spacing = bottom ? RING.bottomPipSpacing : RING.pipSpacing;
  const stepDegrees = (spacing / radius) * (180 / Math.PI);
  return Math.floor(Math.abs(to - from) / stepDegrees) + 1;
}

/** `count` ticks evenly along a side's whole span, from its bottom end (the swarm, P7c). */
export function tickAngles(side: GaugeSide, count: number): number[] {
  if (count <= 0) {
    return [];
  }
  const [from, to] = sideSpan(side);
  if (count === 1) {
    return [(from + to) / 2];
  }
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
}

/** The separators' angles: just inside the two ends of the ring's bottom gap, left then right (P7c). */
export function separatorAngles(): readonly [number, number] {
  const [left, right] = sideSpan('bottom');
  return [left - RING.separator.inset, right + RING.separator.inset];
}

function fixed(value: number): string {
  return value.toFixed(2);
}
