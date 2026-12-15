import { describe, expect, it } from 'vitest';
import { DEFAULT_CROSSHAIR, type CrosshairStyle } from '../../src/ui/crosshairStyle';
import { ICON_BOX } from '../../src/ui/weaponIcons';
import {
  SLASH_HALF,
  along,
  arcPath,
  dashSpans,
  heatGradient,
  ICON_GAP,
  iconPlace,
  pointAt,
  ringLayout,
  sideSpan,
  slashes,
  type RingLayout,
} from '../../src/ui/ringGeometry';

const CENTER = { x: 0, y: 0 };
/** How close two gaps must be to count as even (px). */
const EVEN = 0.05;

type Point = { readonly x: number; readonly y: number };
const at = (radius: number, angle: number): Point => pointAt(CENTER, radius, angle);
const span = (spans: [number, number][], i: number): [number, number] => spans[i] ?? [0, 0];

/** Distance from `p` to the segment a–b. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The visible gap between a dash end (round, `thickness` wide) at `angle` and the tick at `slash`. */
function endToSlash(layout: RingLayout, angle: number, slash: number): number {
  const { distance, thickness } = layout.style.gauges;
  const { inner, outer } = slashes(layout);
  const end = at(distance, angle);
  return toSegment(end, at(inner, slash), at(outer, slash)) - thickness / 2 - SLASH_HALF;
}

/** The visible gap between two dash ends (both round, `thickness` wide). */
function endToEnd(layout: RingLayout, a: number, b: number): number {
  const { distance, thickness } = layout.style.gauges;
  const p = at(distance, a);
  const q = at(distance, b);
  return Math.hypot(p.x - q.x, p.y - q.y) - thickness;
}

const withGauges = (gauges: Partial<CrosshairStyle['gauges']>): CrosshairStyle => ({
  ...DEFAULT_CROSSHAIR,
  gauges: { ...DEFAULT_CROSSHAIR.gauges, ...gauges },
});

/** The default and a few edited styles: even spacing must hold for each. */
const STYLES: readonly [string, CrosshairStyle][] = [
  ['default', DEFAULT_CROSSHAIR],
  ['near gauges, longer arcs', withGauges({ distance: 19, span: 100, gap: 2 })],
  ['thin, wide gaps', withGauges({ thickness: 1, gap: 5, roundGap: 3 })],
  ['short ticks', { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks, slashLength: 2 } }],
];

describe('sideSpan', () => {
  const layout = ringLayout(DEFAULT_CROSSHAIR);

  it('each side arc spans the style’s length; the top and bottom gaps are equal', () => {
    const [rightFrom, rightTo] = sideSpan(layout, 'right');
    const [leftFrom, leftTo] = sideSpan(layout, 'left');
    expect(rightFrom - rightTo).toBe(DEFAULT_CROSSHAIR.gauges.span);
    expect(leftTo - leftFrom).toBe(DEFAULT_CROSSHAIR.gauges.span);
    expect(leftFrom - rightFrom).toBe(rightTo + 360 - leftTo);
  });

  it('half way along the right arc is three o’clock', () => {
    expect(along(sideSpan(layout, 'right'), 0.5)).toBeCloseTo(0, 9);
  });
});

describe('paths', () => {
  it('arcs sweep clockwise when the angle grows, counterclockwise when it shrinks', () => {
    expect(arcPath(CENTER, 10, 0, 90)).toContain(' 0 0 1 ');
    expect(arcPath(CENTER, 10, 90, 0)).toContain(' 0 0 0 ');
  });
});

describe.each(STYLES)('even spacing on the outer circle (P13, P14): %s', (_name, style) => {
  const layout = ringLayout(style);
  const { angles, inner, outer } = slashes(layout);
  const [leftEnd, rightEnd] = sideSpan(layout, 'bottom');
  const mines = dashSpans(layout, 'bottom', 3);

  it('arc end → tick is the gap, on both sides', () => {
    expect(Math.abs(endToSlash(layout, leftEnd, angles[0]) - layout.gap)).toBeLessThan(EVEN);
    expect(Math.abs(endToSlash(layout, rightEnd, angles[1]) - layout.gap)).toBeLessThan(EVEN);
  });

  it('tick → nearest utility dash is the gap, on both sides', () => {
    const left = endToSlash(layout, span(mines, 0)[0], angles[0]);
    const right = endToSlash(layout, span(mines, 2)[1], angles[1]);
    expect(Math.abs(left - layout.gap)).toBeLessThan(EVEN);
    expect(Math.abs(right - layout.gap)).toBeLessThan(EVEN);
  });

  it('dash → dash: the tick gap at the bottom, the round gap up a side', () => {
    const { roundGap } = style.gauges;
    // The utility's dashes keep the tick gap (P15); a side's use the round gap.
    const bottomGap = endToEnd(layout, span(mines, 0)[1], span(mines, 1)[0]);
    expect(Math.abs(bottomGap - layout.gap)).toBeLessThan(EVEN);
    const rounds = dashSpans(layout, 'right', 6);
    for (let i = 1; i < rounds.length; i++) {
      const gap = endToEnd(layout, span(rounds, i - 1)[1], span(rounds, i)[0]);
      expect(Math.abs(gap - roundGap)).toBeLessThan(EVEN);
    }
  });

  it('ticks sit across the outer circle; a side’s dashes fill exactly its arc', () => {
    expect((inner + outer) / 2).toBeCloseTo(style.gauges.distance, 9);
    for (const side of ['left', 'right'] as const) {
      const [bottom, top] = sideSpan(layout, side);
      const dashes = dashSpans(layout, side, 3);
      expect(span(dashes, 0)[0]).toBe(bottom);
      expect(span(dashes, 2)[1]).toBeCloseTo(top, 9);
    }
  });
});

describe('dashes', () => {
  const layout = ringLayout(DEFAULT_CROSSHAIR);

  it('the bottom’s dashes go left to right, the sides’ from the bottom up', () => {
    const bottom = dashSpans(layout, 'bottom', 3);
    expect(span(bottom, 0)[0]).toBeGreaterThan(span(bottom, 2)[1]);
    const right = dashSpans(layout, 'right', 3);
    expect(span(right, 0)[0]).toBeGreaterThan(span(right, 2)[1]);
    const left = dashSpans(layout, 'left', 3);
    expect(span(left, 0)[0]).toBeLessThan(span(left, 2)[1]);
  });

  it('one round is one dash filling the whole stretch', () => {
    const [bottom, top] = sideSpan(layout, 'right');
    expect(dashSpans(layout, 'right', 1)).toEqual([[bottom, top]]);
  });

  it('too many rounds close the gaps and shrink to dots, never past the stretch', () => {
    const [bottom, top] = sideSpan(layout, 'right');
    const crowded = dashSpans(layout, 'right', 200);
    expect(span(crowded, 0)[0]).toBe(bottom);
    expect(span(crowded, 199)[1]).toBeCloseTo(top, 9);
    for (const [from, to] of crowded) {
      expect(from).toBeGreaterThanOrEqual(to);
    }
  });

  it('without ticks the utility’s dashes keep the gap from the arcs’ ends', () => {
    const style = { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks, slashes: false } };
    const free = ringLayout(style);
    const [, rightEnd] = sideSpan(free, 'bottom');
    const mines = dashSpans(free, 'bottom', 3);
    expect(Math.abs(endToEnd(free, span(mines, 2)[1], rightEnd) - free.gap)).toBeLessThan(EVEN);
  });

  it('no rounds, no dashes', () => {
    expect(dashSpans(layout, 'bottom', 0)).toEqual([]);
  });
});

describe('heat gradient fixed along the arc (P16)', () => {
  const layout = ringLayout(DEFAULT_CROSSHAIR);

  it('runs from the arc’s bottom end (cold) to its top end (full), on a vertical chord', () => {
    for (const side of ['left', 'right'] as const) {
      const { from, to, stops } = heatGradient(layout, side);
      const [bottom, top] = sideSpan(layout, side);
      expect(from.x).toBeCloseTo(to.x, 9);
      expect(from.y).toBeCloseTo(at(DEFAULT_CROSSHAIR.gauges.distance, bottom).y, 9);
      expect(to.y).toBeCloseTo(at(DEFAULT_CROSSHAIR.gauges.distance, top).y, 9);
      expect(stops[0]?.offset).toBeCloseTo(0, 9);
      expect(stops.at(-1)?.offset).toBeCloseTo(1, 9);
    }
  });

  it('each HUD color stop lands where its share of the arc does, in order', () => {
    const { stops } = heatGradient(layout, 'right');
    const offsets = stops.map((stop) => stop.offset);
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
    // Half way along the arc is level with the center: half way along the chord.
    expect(stops[2]?.offset).toBeCloseTo(0.5, 9);
  });
});

describe('iconPlace', () => {
  const styles: [string, CrosshairStyle][] = [
    ['default', DEFAULT_CROSSHAIR],
    [
      'near, thick',
      { ...DEFAULT_CROSSHAIR, gauges: { ...DEFAULT_CROSSHAIR.gauges, distance: 16, thickness: 4 } },
    ],
    ['far', { ...DEFAULT_CROSSHAIR, gauges: { ...DEFAULT_CROSSHAIR.gauges, distance: 40 } }],
  ];

  it.each(styles)(
    'each icon sits outside the outer circle, clear of the gauges (%s)',
    (_, style) => {
      const layout = ringLayout(style);
      const { distance, thickness } = style.gauges;
      for (const side of ['left', 'right', 'bottom'] as const) {
        const center = iconPlace(layout, side);
        // The icon box's nearest point to the reticle's center.
        const nearX = Math.max(0, Math.abs(center.x) - ICON_BOX.halfWidth);
        const nearY = Math.max(0, Math.abs(center.y) - ICON_BOX.halfHeight);
        expect(Math.hypot(nearX, nearY)).toBeGreaterThanOrEqual(
          distance + thickness / 2 + ICON_GAP - 1e-9,
        );
      }
    },
  );

  it('left and right icons mirror each other beside the arcs; the utility icon is below', () => {
    const layout = ringLayout(DEFAULT_CROSSHAIR);
    const right = iconPlace(layout, 'right');
    expect(iconPlace(layout, 'left')).toEqual({ x: -right.x, y: 0 });
    expect(right.y).toBe(0);
    expect(iconPlace(layout, 'bottom').x).toBe(0);
    expect(iconPlace(layout, 'bottom').y).toBeGreaterThan(DEFAULT_CROSSHAIR.gauges.distance);
  });
});
