import type { ScreenXY } from './edgeArrow';
import type { GaugeSide } from './crosshairGauges';

/**
 * The split ring's shape (P7): its radius (px), and how much of it each side's
 * arc spans (Brendan: start at 110°, adjust from there). Angles are in degrees
 * on screen: 0 = right, 90 = down (y grows down), so they turn clockwise.
 */
export const RING = { radius: 13, span: 110, pipRadius: 2.2, maxPipStep: 17 } as const;

/** A side's arc as [bottom end, top end] in screen degrees: gauges fill from the bottom up. */
export function sideSpan(side: GaugeSide): readonly [number, number] {
  const half = RING.span / 2;
  switch (side) {
    case 'right':
      return [half, -half];
    case 'left':
      return [180 - half, 180 + half];
    case 'bottom': {
      // The gap under the ring, left to right, inset so pips clear the side arcs.
      const gap = 180 - RING.span;
      return [90 + gap / 2 - 10, 90 - gap / 2 + 10];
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

/**
 * Where `count` pips sit along a side's span, bottom end first (for the bottom,
 * left to right): evenly spread, but never further apart than `maxPipStep`°,
 * so a few pips bunch in the middle instead of scattering.
 */
export function pipAngles(side: GaugeSide, count: number): number[] {
  if (count <= 0) {
    return [];
  }
  const [from, to] = sideSpan(side);
  const middle = (from + to) / 2;
  if (count === 1) {
    return [middle];
  }
  const fullStep = (to - from) / (count - 1);
  const step = Math.sign(fullStep) * Math.min(Math.abs(fullStep), RING.maxPipStep);
  const first = middle - (step * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => first + step * i);
}

/**
 * A refilling pip's wedge (P7: "fills like a clock"): from 12 o'clock clockwise,
 * `fraction` (0 … 1) of a circle of `radius` around `center`. Undefined when
 * empty; a full one is drawn as a plain circle instead.
 */
export function wedgePath(center: ScreenXY, radius: number, fraction: number): string | undefined {
  if (fraction <= 0 || fraction >= 1) {
    return undefined;
  }
  const end = pointAt(center, radius, -90 + 360 * fraction);
  const large = fraction > 0.5 ? 1 : 0;
  return `M ${fixed(center.x)} ${fixed(center.y)} L ${fixed(center.x)} ${fixed(center.y - radius)} A ${radius} ${radius} 0 ${large} 1 ${fixed(end.x)} ${fixed(end.y)} Z`;
}

function fixed(value: number): string {
  return value.toFixed(2);
}
