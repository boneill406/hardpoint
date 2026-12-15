import type { ScreenXY } from './edgeArrow';
import { HEAT_STOPS, type GaugeSide } from './crosshairGauges';
import type { CrosshairStyle } from './crosshairStyle';
import { ICON_BOX } from './weaponIcons';

/**
 * The crosshair's geometry (P7–P13), from its `CrosshairStyle`: every
 * indicator on the outer circle (`gauges.distance`; the reticle inside is
 * `reticleGeometry`'s): the side arcs, ticks past their bottom ends, and
 * rounds as dashes (P13): a side's arc cut into one dash per round, the
 * utility's dashes between the ticks. Angles are in degrees on screen:
 * 0 = right, 90 = down (y grows down), so they turn clockwise. Distances in
 * px. Pure, tested.
 */

/** Half a slash's width (px). */
export const SLASH_HALF = 0.6;

/** A style and the gap in use round the ticks (arc end → tick → dash; dash → dash is `roundGap`). */
export interface RingLayout {
  readonly style: CrosshairStyle;
  readonly gap: number;
}

export function ringLayout(style: CrosshairStyle): RingLayout {
  return { style, gap: style.gauges.gap };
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

/** Space (px) between a gauge's stroke and its weapon icon. */
export const ICON_GAP = 2.5;

/**
 * Where a side's weapon icon (P17) is centered: just outside the outer
 * circle, beside the arc's middle (left and right) or below the utility's
 * dashes (bottom), `ICON_GAP` clear of the stroke.
 */
export function iconPlace(layout: RingLayout, side: GaugeSide): ScreenXY {
  const { distance, thickness } = layout.style.gauges;
  const clear = distance + thickness / 2 + ICON_GAP;
  switch (side) {
    case 'right':
      return { x: clear + ICON_BOX.halfWidth, y: 0 };
    case 'left':
      return { x: -(clear + ICON_BOX.halfWidth), y: 0 };
    case 'bottom':
      return { x: 0, y: clear + ICON_BOX.halfHeight };
  }
}

/**
 * The slashes (P10: ticks on the outer circle, Brendan): one past each side
 * arc's bottom end, `gap` clear of the arc's rounded end, crossing the circle
 * `slashLength` long. Their angles (left, right) and inner and outer radii.
 */
export function slashes(layout: RingLayout): {
  readonly angles: readonly [number, number];
  readonly inner: number;
  readonly outer: number;
} {
  const { gauges, marks } = layout.style;
  const inner = gauges.distance - marks.slashLength / 2;
  const outer = gauges.distance + marks.slashLength / 2;
  const off = slashOffset(layout);
  const [left, right] = sideSpan(layout, 'bottom');
  return { angles: [left - off, right + off], inner, outer };
}

/** How far (degrees) past its arc's end a slash sits: the arc's cap, the gap, half the stroke. */
function slashOffset(layout: RingLayout): number {
  const { gauges, marks } = layout.style;
  const wanted = gauges.thickness / 2 + layout.gap + SLASH_HALF;
  const half = marks.slashLength / 2;
  return clearAngle(gauges.distance, wanted, gauges.distance - half, gauges.distance + half);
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

/** The angle `fraction` (0 … 1) of the way along a span. */
export function along(span: readonly [number, number], fraction: number): number {
  return span[0] + (span[1] - span[0]) * fraction;
}

/**
 * Where `count` rounds' dashes go (P13, Brendan), as [from, to] centerline
 * angles in order (a side's from its bottom end up; the bottom's left to
 * right). Each is stroked `gauges.thickness` wide with round ends, so the
 * visible space between a side's dashes is `roundGap` (P14: tighter than
 * `gap`, so a 6-round magazine's dashes stay readable), the utility's `gap`. A side's dashes fill its arc's
 * span; the bottom's fill the stretch between the ticks, `gap` clear of them
 * (no ticks: `gap` clear of the arcs' ends). Too many to fit: the gaps close
 * up and the dashes become dots, never spilling past their stretch.
 */
export function dashSpans(layout: RingLayout, side: GaugeSide, count: number): [number, number][] {
  if (count <= 0) {
    return [];
  }
  const [start, end] = side === 'bottom' ? bottomStretch(layout) : sideSpan(layout, side);
  const direction = Math.sign(end - start) || 1;
  const total = Math.abs(end - start);
  const { distance, thickness } = layout.style.gauges;
  // A side's rounds sit `roundGap` apart (P14); the utility's keep the wider
  // tick `gap` (P15, Brendan: packed tighter they looked crowded).
  const between = side === 'bottom' ? layout.gap : layout.style.gauges.roundGap;
  const wantedGap = chordAngle(between + thickness, distance);
  const gap = count > 1 ? Math.min(wantedGap, total / (count - 1)) : 0;
  const length = Math.max(0, (total - gap * (count - 1)) / count);
  return Array.from({ length: count }, (_, i) => {
    const from = start + direction * i * (length + gap);
    return [from, from + direction * length];
  });
}

/** The utility's stretch at the bottom, left to right: between the ticks, `gap` clear of them. */
function bottomStretch(layout: RingLayout): readonly [number, number] {
  const [left, right] = sideSpan(layout, 'bottom');
  const clear = utilityClearance(layout);
  return [left - clear, right + clear];
}

/**
 * How far (degrees) from an arc's bottom end the nearest utility dash's
 * centerline end must be: past the tick and `gap` clear of it (its round end
 * included), or (no ticks) `gap` clear of the arc's rounded end.
 */
function utilityClearance(layout: RingLayout): number {
  const { gauges, marks } = layout.style;
  const radius = gauges.distance;
  const cap = gauges.thickness / 2;
  if (!marks.slashes) {
    return chordAngle(2 * cap + layout.gap, radius);
  }
  const half = marks.slashLength / 2;
  const fromSlash = clearAngle(radius, SLASH_HALF + layout.gap + cap, radius - half, radius + half);
  return slashOffset(layout) + fromSlash;
}

/**
 * A side's heat gradient fixed along its arc (P16, Brendan: like the HUD bar,
 * green at the cold end to red at the full end, revealed as heat fills it,
 * instead of the whole arc changing color). An SVG linear gradient runs along
 * a straight line, so it goes from the arc's bottom end to its top end (a
 * vertical chord: the side arcs are symmetric about the horizontal) and each
 * HUD color stop is placed where its share of the arc lands on that line.
 */
export function heatGradient(
  layout: RingLayout,
  side: 'left' | 'right',
): {
  readonly from: ScreenXY;
  readonly to: ScreenXY;
  readonly stops: readonly { readonly offset: number; readonly rgb: readonly number[] }[];
} {
  const span = sideSpan(layout, side);
  const radius = layout.style.gauges.distance;
  const from = pointAt({ x: 0, y: 0 }, radius, span[0]);
  const to = pointAt({ x: 0, y: 0 }, radius, span[1]);
  const stops = HEAT_STOPS.map(([at, r, g, b]) => {
    const y = pointAt({ x: 0, y: 0 }, radius, along(span, at)).y;
    return { offset: (y - from.y) / (to.y - from.y), rgb: [r, g, b] };
  });
  return { from, to, stops };
}

/** The angle (degrees) between two points on a circle of `radius` that are `distance` apart. */
function chordAngle(distance: number, radius: number): number {
  return toDegrees(2 * Math.asin(Math.min(1, distance / (2 * radius))));
}

/**
 * The least angle (degrees) round a circle of `radius` from a radial stroke
 * (from `inner` to `outer` at angle 0) at which a point is `wanted` px clear
 * of it. Bisection: the clearance grows with the angle.
 */
function clearAngle(radius: number, wanted: number, inner: number, outer: number): number {
  const clearance = (degrees: number): number =>
    toSegment(pointAt({ x: 0, y: 0 }, radius, degrees), { x: inner, y: 0 }, { x: outer, y: 0 });
  let low = 0;
  let high = 180;
  if (clearance(high) < wanted) {
    return high;
  }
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
