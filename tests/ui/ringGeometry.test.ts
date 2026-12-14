import { describe, expect, it } from 'vitest';
import { DEFAULT_CROSSHAIR, type CrosshairStyle } from '../../src/ui/crosshairStyle';
import {
  MIN_PIP_GAP,
  PIP_OUTLINE,
  SLASH_HALF,
  along,
  arcPath,
  pipLayout,
  pointAt,
  ringLayout,
  sectorPath,
  segmentSpans,
  sideSpan,
  slashes,
  type PipSpot,
  type RingLayout,
} from '../../src/ui/ringGeometry';

const CENTER = { x: 0, y: 0 };
/** How close two gaps must be to count as even (px). */
const EVEN = 0.15;

type Point = { readonly x: number; readonly y: number };
const at = (radius: number, angle: number): Point => pointAt(CENTER, radius, angle);
const spot = (spots: PipSpot[], i: number): PipSpot => spots[i] ?? { angle: 0, radius: 0, size: 0 };

/** Distance from `p` to the segment a–b. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The visible gap between a round and the slash at `angle`. */
function roundToSlash(layout: RingLayout, round: PipSpot, angle: number): number {
  const { inner, outer } = slashes(layout);
  const center = at(round.radius, round.angle);
  const visible = round.size + PIP_OUTLINE / 2;
  return toSegment(center, at(inner, angle), at(outer, angle)) - visible - SLASH_HALF;
}

/** The default and a few edited styles: even spacing must hold for each. */
const STYLES: readonly [string, CrosshairStyle][] = [
  ['default', DEFAULT_CROSSHAIR],
  ['far gauges', { ...DEFAULT_CROSSHAIR, gauges: { ...DEFAULT_CROSSHAIR.gauges, distance: 26 } }],
  [
    'big circles, short arcs',
    { ...DEFAULT_CROSSHAIR, gauges: { ...DEFAULT_CROSSHAIR.gauges, pipRadius: 2.2, span: 90 } },
  ],
  ['long slashes', { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks, slashLength: 7 } }],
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

  it('a salvo segment is a closed band', () => {
    expect(sectorPath(CENTER, 8, 12, 0, 30)).toMatch(/^M .* Z$/);
  });
});

describe.each(STYLES)('even spacing around the slashes (Brendan, P7d): %s', (_name, style) => {
  const layout = ringLayout(style);
  const { angles, inner, outer } = slashes(layout);
  const mines = pipLayout(layout, 'bottom', 3);

  it('arc end → slash is the gap, on both sides', () => {
    const [left, right] = sideSpan(layout, 'bottom');
    for (const [end, slash] of [
      [left, angles[0]],
      [right, angles[1]],
    ] as const) {
      const arcEnd = at(style.gauges.distance, end);
      const clear =
        toSegment(arcEnd, at(inner, slash), at(outer, slash)) -
        style.gauges.thickness / 2 -
        SLASH_HALF;
      expect(Math.abs(clear - layout.gap)).toBeLessThan(EVEN);
    }
  });

  it('the slashes and the utility’s rounds sit on the outer circle (P10)', () => {
    expect((inner + outer) / 2).toBeCloseTo(style.gauges.distance, 9);
    for (const mine of mines) {
      expect(mine.radius).toBe(style.gauges.distance);
    }
  });

  it('slash → nearest circle is the gap, on both sides', () => {
    expect(Math.abs(roundToSlash(layout, spot(mines, 0), angles[0]) - layout.gap)).toBeLessThan(
      EVEN,
    );
    expect(Math.abs(roundToSlash(layout, spot(mines, 2), angles[1]) - layout.gap)).toBeLessThan(
      EVEN,
    );
  });

  it('circle → circle is the gap', () => {
    const a = at(spot(mines, 0).radius, spot(mines, 0).angle);
    const b = at(spot(mines, 1).radius, spot(mines, 1).angle);
    const between = Math.hypot(a.x - b.x, a.y - b.y) - 2 * layout.pipVisible;
    expect(Math.abs(between - layout.gap)).toBeLessThan(EVEN);
  });

  it('a magazine’s first round is at least the gap clear of its slash; none touch a slash', () => {
    const right = pipLayout(layout, 'right', 6);
    expect(roundToSlash(layout, spot(right, 0), angles[1])).toBeGreaterThan(layout.gap - EVEN);
    for (const round of [...right, ...pipLayout(layout, 'left', 6)]) {
      expect(roundToSlash(layout, round, angles[0])).toBeGreaterThan(layout.gap - EVEN);
      expect(roundToSlash(layout, round, angles[1])).toBeGreaterThan(layout.gap - EVEN);
    }
  });
});

describe('magazines and salvos', () => {
  const layout = ringLayout(DEFAULT_CROSSHAIR);

  /** A round's center angle measured from the side's bottom end, toward its top (degrees). */
  const into = (round: PipSpot): number => {
    const [bottom, top] = sideSpan(layout, 'right');
    return (round.angle - bottom) * Math.sign(top - bottom);
  };
  /** The visible gap between two neighbouring rounds (px). */
  const between = (a: PipSpot, b: PipSpot): number => {
    const p = at(a.radius, a.angle);
    const q = at(b.radius, b.angle);
    return Math.hypot(p.x - q.x, p.y - q.y) - (a.size + b.size + 0.8);
  };

  it('six rounds fit along a side at their own spacing and size', () => {
    const rounds = pipLayout(layout, 'right', 6);
    const last = spot(rounds, 5);
    expect(into(last) + (last.size / last.radius) * (180 / Math.PI)).toBeLessThanOrEqual(
      DEFAULT_CROSSHAIR.gauges.span,
    );
    expect(spot(rounds, 0).size).toBe(DEFAULT_CROSSHAIR.gauges.pipRadius);
  });

  it('too many rounds pack tighter but stay inside the side’s sub-arc, not touching', () => {
    const rounds = pipLayout(layout, 'right', 12);
    const last = spot(rounds, 11);
    expect(into(last)).toBeLessThanOrEqual(DEFAULT_CROSSHAIR.gauges.span);
    for (let i = 1; i < rounds.length; i++) {
      expect(between(spot(rounds, i - 1), spot(rounds, i))).toBeGreaterThanOrEqual(
        MIN_PIP_GAP - 0.01,
      );
    }
  });

  it('rounds shrink only when even the tightest packing can’t fit them', () => {
    const packed = pipLayout(layout, 'right', 8);
    expect(spot(packed, 0).size).toBe(DEFAULT_CROSSHAIR.gauges.pipRadius);
    expect(between(spot(packed, 0), spot(packed, 1))).toBeLessThan(
      DEFAULT_CROSSHAIR.gauges.pipSpacing - 2 * DEFAULT_CROSSHAIR.gauges.pipRadius - PIP_OUTLINE,
    );
    const crowded = pipLayout(layout, 'right', 30);
    expect(spot(crowded, 0).size).toBeLessThan(DEFAULT_CROSSHAIR.gauges.pipRadius);
    expect(into(spot(crowded, 29))).toBeLessThanOrEqual(DEFAULT_CROSSHAIR.gauges.span);
  });

  it('extra utility rounds pack between the slashes without touching them', () => {
    const { angles } = slashes(layout);
    const rounds = pipLayout(layout, 'bottom', 6);
    for (const round of rounds) {
      expect(roundToSlash(layout, round, angles[0])).toBeGreaterThan(layout.gap - EVEN);
      expect(roundToSlash(layout, round, angles[1])).toBeGreaterThan(layout.gap - EVEN);
    }
  });

  it('rounds sit on the gauge layer, never touching each other', () => {
    const rounds = pipLayout(layout, 'right', 6);
    expect(spot(rounds, 0).radius).toBe(DEFAULT_CROSSHAIR.gauges.distance);
    const a = at(spot(rounds, 0).radius, spot(rounds, 0).angle);
    const b = at(spot(rounds, 1).radius, spot(rounds, 1).angle);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * layout.pipVisible + 1);
  });

  it('the swarm’s arc splits into three salvo segments filling the span', () => {
    const spans = segmentSpans(layout, 'left', 3);
    const [bottom, top] = sideSpan(layout, 'left');
    expect(spans).toHaveLength(3);
    expect(spans[0]?.[0]).toBe(bottom);
    expect(spans[2]?.[1]).toBeCloseTo(top, 9);
  });

  it('without slashes, the first round just sits inside the arc’s span', () => {
    const style = { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks, slashes: false } };
    const free = ringLayout(style);
    const [bottom] = sideSpan(free, 'right');
    expect(spot(pipLayout(free, 'right', 1), 0).angle).toBeLessThan(bottom);
    expect(spot(pipLayout(free, 'right', 1), 0).angle).toBeGreaterThan(bottom - 10);
  });
});
