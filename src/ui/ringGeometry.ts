import type { ScreenXY } from './edgeArrow';
import type { GaugeSide } from './crosshairGauges';
import type { CrosshairStyle } from './crosshairStyle';

/**
 * The crosshair's geometry (P7, P8, P9), from its `CrosshairStyle`: the
 * indicators on the outer circle (`gauges.distance`; the reticle inside is
 * `reticleGeometry`'s), slashes continuing the side
 * arcs' bottom ends, the utility's circles between them. Angles are in
 * degrees on screen: 0 = right, 90 = down (y grows down), so they turn
 * clockwise. Distances in px. Pure, tested.
 */

/** A round's outline width (px); its visible radius is `pipRadius + PIP_OUTLINE / 2`. */
export const PIP_OUTLINE = 0.8;
/** Half a slash's width (px). */
export const SLASH_HALF = 0.6;

/** A style with its derived numbers: the gap in use (solved when `evenSpacing`), a round's visible radius. */
export interface RingLayout {
  readonly style: CrosshairStyle;
  readonly gap: number;
  readonly pipVisible: number;
}

export function ringLayout(style: CrosshairStyle): RingLayout {
  const pipVisible = style.gauges.pipRadius + PIP_OUTLINE / 2;
  const solved = style.gauges.evenSpacing ? evenGap(style, pipVisible) : undefined;
  return { style, gap: solved ?? style.gauges.gap, pipVisible };
}

/** A side's arc as [bottom end, top end] in screen degrees: gauges fill from the bottom up. */
export function sideSpan(layout: RingLayout, side: GaugeSide): readonly [number, number] {
  const half = layout.style.gauges.span / 2;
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
export function slashes(layout: RingLayout): {
  readonly angles: readonly [number, number];
  readonly inner: number;
  readonly outer: number;
} {
  const { gauges, marks } = layout.style;
  const inner = gauges.distance + gauges.thickness / 2 + layout.gap + SLASH_HALF;
  const [left, right] = sideSpan(layout, 'bottom');
  return { angles: [left, right], inner, outer: inner + marks.slashLength };
}

/** The point at `degrees` on a circle of `radius` around `center`. */
export function pointAt(center: ScreenXY, radius: number, degrees: number): ScreenXY {
  const radians = toRadians(degrees);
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

/** A closed band between two radii from `from` to `to` degrees: an enclosed salvo segment (P8). */
export function sectorPath(
  center: ScreenXY,
  inner: number,
  outer: number,
  from: number,
  to: number,
): string {
  const a = pointAt(center, outer, from);
  const b = pointAt(center, outer, to);
  const c = pointAt(center, inner, to);
  const d = pointAt(center, inner, from);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  const sweep = to > from ? 1 : 0;
  return [
    `M ${fixed(a.x)} ${fixed(a.y)}`,
    `A ${outer} ${outer} 0 ${large} ${sweep} ${fixed(b.x)} ${fixed(b.y)}`,
    `L ${fixed(c.x)} ${fixed(c.y)}`,
    `A ${inner} ${inner} 0 ${large} ${1 - sweep} ${fixed(d.x)} ${fixed(d.y)}`,
    'Z',
  ].join(' ');
}

/** The angle `fraction` (0 … 1) of the way along a span. */
export function along(span: readonly [number, number], fraction: number): number {
  return span[0] + (span[1] - span[0]) * fraction;
}

/** Where one round sits: its angle (screen degrees), distance from the center (px) and circle radius (px). */
export interface PipSpot {
  readonly angle: number;
  readonly radius: number;
  /** The circle's radius as drawn (the style's, unless rounds had to shrink to fit). */
  readonly size: number;
}

/** The least visible space between two neighbouring rounds when packed (px). */
export const MIN_PIP_GAP = 0.6;
/** The smallest a round's visible radius may shrink to (px). */
const MIN_PIP_VISIBLE = 0.7;

/** The ring the utility's circles sit on: level with the slashes' middles. */
export function utilityRing(layout: RingLayout): number {
  const { inner, outer } = slashes(layout);
  return (inner + outer) / 2;
}

/**
 * Where `count` rounds sit, never past their stretch of the outer circle
 * (P9, Brendan): if they don't fit at their spacing they pack tighter (down
 * to `MIN_PIP_GAP` apart), and only then shrink. Utility: under the ring's
 * bottom gap on `utilityRing`, `gap` apart, centered, `gap` clear of the
 * slashes (with `evenSpacing`, three come out even). A side's (magazines): on
 * the outer circle in place of the arc, from its bottom end up, `pipSpacing`
 * apart, the first `gap` clear of the slash, the last inside the arc's span.
 * In order from the bottom end (for the bottom, left to right).
 */
export function pipLayout(layout: RingLayout, side: GaugeSide, count: number): PipSpot[] {
  if (count <= 0) {
    return [];
  }
  if (side === 'bottom') {
    return bottomPips(layout, count);
  }
  const radius = layout.style.gauges.distance;
  const span = layout.style.gauges.span;
  const [bottom, top] = sideSpan(layout, side);
  const direction = Math.sign(top - bottom);
  const room = (visible: number): number =>
    span - firstPipOffset(layout, radius, visible) - toDegrees(visible / radius);
  const want = toDegrees(layout.style.gauges.pipSpacing / radius);
  const { visible, step } = fitRow(count, layout.pipVisible, radius, () => want, room);
  const offset = firstPipOffset(layout, radius, visible);
  return Array.from({ length: count }, (_, i) => ({
    angle: bottom + direction * (offset + step * i),
    radius,
    size: visible - PIP_OUTLINE / 2,
  }));
}

function bottomPips(layout: RingLayout, count: number): PipSpot[] {
  const radius = utilityRing(layout);
  const halfGap = 90 - layout.style.gauges.span / 2;
  const room = (visible: number): number => {
    const clear = Math.min(1, (SLASH_HALF + layout.gap + visible) / radius);
    return 2 * (halfGap - toDegrees(Math.asin(clear)));
  };
  const want = (visible: number): number => toDegrees((2 * visible + layout.gap) / radius);
  const { visible, step } = fitRow(count, layout.pipVisible, radius, want, room);
  const first = 90 + (step * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => ({
    angle: first - step * i,
    radius,
    size: visible - PIP_OUTLINE / 2,
  }));
}

/**
 * The round size and step (degrees) for `count` rounds in `room(visible)`
 * degrees of stretch (the span their centers may cover): the wanted step if
 * it fits, else tighter, and only if even `MIN_PIP_GAP` doesn't fit, smaller
 * rounds (the largest that fit, by bisection).
 */
function fitRow(
  count: number,
  visible: number,
  radius: number,
  want: (visible: number) => number,
  room: (visible: number) => number,
): { visible: number; step: number } {
  const tightest = (v: number): number => toDegrees((2 * v + MIN_PIP_GAP) / radius);
  const fits = (v: number): boolean =>
    count <= 1 ? room(v) >= 0 : room(v) / (count - 1) >= tightest(v);
  let size = visible;
  if (!fits(size)) {
    let low = MIN_PIP_VISIBLE;
    let high = visible;
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2;
      if (fits(middle)) {
        low = middle;
      } else {
        high = middle;
      }
    }
    size = low;
  }
  const step = count <= 1 ? 0 : Math.min(want(size), Math.max(0, room(size)) / (count - 1));
  return { visible: size, step };
}

/**
 * A side arc cut into `count` equal segments `gap` apart (the swarm: one per
 * salvo), as [from, to] spans from the bottom up.
 */
export function segmentSpans(
  layout: RingLayout,
  side: GaugeSide,
  count: number,
): [number, number][] {
  if (count <= 0) {
    return [];
  }
  const [bottom, top] = sideSpan(layout, side);
  const direction = Math.sign(top - bottom);
  const gapDegrees = toDegrees((layout.gap + PIP_OUTLINE) / layout.style.gauges.distance);
  const length = (Math.abs(top - bottom) - gapDegrees * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const from = bottom + direction * i * (length + gapDegrees);
    return [from, from + direction * length];
  });
}

/**
 * How far (degrees) into its side the first magazine round sits: at least far
 * enough that it lies inside the arc's span, and (with slashes) `gap` clear of
 * the slash, measured to the nearest point of the slash stroke.
 */
function firstPipOffset(layout: RingLayout, radius: number, pipVisible: number): number {
  const { gap } = layout;
  const inside = toDegrees(pipVisible / radius);
  if (!layout.style.marks.slashes) {
    return inside;
  }
  const { inner, outer } = slashes(layout);
  const wanted = SLASH_HALF + gap + pipVisible;
  const clearance = (offset: number): number => {
    const pip = pointAt({ x: 0, y: 0 }, radius, offset);
    return toSegment(pip, { x: inner, y: 0 }, { x: outer, y: 0 });
  };
  if (clearance(inside) >= wanted) {
    return inside;
  }
  let low = inside;
  let high = 180;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (clearance(middle) < wanted) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return high;
}

/**
 * The gap that makes every spacing around the slashes equal (Brendan, P7d):
 * arc end → slash, slash → nearest of three utility circles, circle → circle.
 * Undefined when no gap in range does it (the style's own gap is used then).
 */
function evenGap(style: CrosshairStyle, pipVisible: number): number | undefined {
  const { distance, thickness, span } = style.gauges;
  const mismatch = (gap: number): number | undefined => {
    const inner = distance + thickness / 2 + gap + SLASH_HALF;
    const ring = inner + style.marks.slashLength / 2;
    const reach = (SLASH_HALF + gap + pipVisible) / ring;
    if (reach >= 1) {
      return undefined;
    }
    const first = span / 2 + toDegrees(Math.asin(reach));
    const step = toDegrees((2 * pipVisible + gap) / ring);
    return first + step - 90;
  };
  let low = 0.2;
  let high = 12;
  const atLow = mismatch(low);
  const atHigh = mismatch(high);
  if (atLow === undefined || atLow > 0 || (atHigh !== undefined && atHigh < 0)) {
    return undefined;
  }
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    const value = mismatch(middle);
    if (value === undefined || value > 0) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return low;
}

/** Distance from `p` to the segment a–b. */
function toSegment(p: ScreenXY, a: ScreenXY, b: ScreenXY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

function fixed(value: number): string {
  return value.toFixed(2);
}
