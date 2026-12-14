import { describe, expect, it } from 'vitest';
import {
  PIP_VISIBLE,
  RING,
  along,
  arcPath,
  pipLayout,
  pipsThatFit,
  pointAt,
  segmentSpans,
  sideSpan,
  slashes,
} from '../../src/ui/ringGeometry';

const CENTER = { x: 0, y: 0 };
/** How close two gaps must be to count as even (px). */
const EVEN = 0.15;

type Point = { readonly x: number; readonly y: number };
const at = (radius: number, angle: number): Point => pointAt(CENTER, radius, angle);

/** Distance from `p` to the segment a–b. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The visible gap between a pip and the slash at `angle`. */
function pipToSlash(spot: { angle: number; radius: number }, angle: number): number {
  const { inner, outer } = slashes();
  const center = at(spot.radius, spot.angle);
  return toSegment(center, at(inner, angle), at(outer, angle)) - PIP_VISIBLE - RING.slash.halfWidth;
}

describe('sideSpan', () => {
  it('each side arc spans the ring setting; the top and bottom gaps are equal', () => {
    const [rightFrom, rightTo] = sideSpan('right');
    const [leftFrom, leftTo] = sideSpan('left');
    expect(rightFrom - rightTo).toBe(RING.span);
    expect(leftTo - leftFrom).toBe(RING.span);
    const bottomGap = leftFrom - rightFrom;
    const topGap = rightTo + 360 - leftTo;
    expect(bottomGap).toBe(topGap);
  });
});

describe('arcPath and along', () => {
  it('sweeps clockwise when the angle grows, counterclockwise when it shrinks', () => {
    expect(arcPath(CENTER, 10, 0, 90)).toContain(' 0 0 1 ');
    expect(arcPath(CENTER, 10, 90, 0)).toContain(' 0 0 0 ');
  });

  it('half way along the right arc is three o’clock', () => {
    expect(along(sideSpan('right'), 0.5)).toBeCloseTo(0, 9);
  });
});

describe('even spacing around the slashes (Brendan, P7d)', () => {
  const { angles, inner } = slashes();
  const mines = pipLayout('bottom', 3);

  it('arc end → slash is the gap', () => {
    // The slash starts straight out from the arc's end.
    const arcOuterEdge = RING.radius + RING.arcHalfWidth;
    const slashStart = inner - RING.slash.halfWidth;
    expect(slashStart - arcOuterEdge).toBeCloseTo(RING.gap, 9);
  });

  it('slash → nearest mine is the gap, on both sides', () => {
    expect(
      Math.abs(pipToSlash(mines[0] ?? { angle: 0, radius: 0 }, angles[0]) - RING.gap),
    ).toBeLessThan(EVEN);
    expect(
      Math.abs(pipToSlash(mines[2] ?? { angle: 0, radius: 0 }, angles[1]) - RING.gap),
    ).toBeLessThan(EVEN);
  });

  it('mine → mine is the gap', () => {
    const a = at(mines[0]?.radius ?? 0, mines[0]?.angle ?? 0);
    const b = at(mines[1]?.radius ?? 0, mines[1]?.angle ?? 0);
    expect(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 2 * PIP_VISIBLE - RING.gap)).toBeLessThan(
      EVEN,
    );
  });

  it('a magazine’s bottom pip is the gap clear of its slash, and none touch it', () => {
    const right = pipLayout('right', 6);
    expect(
      Math.abs(pipToSlash(right[0] ?? { angle: 0, radius: 0 }, angles[1]) - RING.gap),
    ).toBeLessThan(EVEN);
    const left = pipLayout('left', 6);
    expect(
      Math.abs(pipToSlash(left[0] ?? { angle: 0, radius: 0 }, angles[0]) - RING.gap),
    ).toBeLessThan(EVEN);
    for (const spot of [...right, ...left]) {
      expect(pipToSlash(spot, angles[0])).toBeGreaterThan(RING.gap - EVEN);
      expect(pipToSlash(spot, angles[1])).toBeGreaterThan(RING.gap - EVEN);
    }
  });

  it('magazine pips sit outside the arc and never touch each other', () => {
    const spots = pipLayout('right', 6);
    for (const spot of spots) {
      expect(spot.radius - PIP_VISIBLE).toBeGreaterThan(RING.radius + RING.arcHalfWidth);
    }
    const a = at(RING.sidePipRing, spots[0]?.angle ?? 0);
    const b = at(RING.sidePipRing, spots[1]?.angle ?? 0);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * PIP_VISIBLE + 1.5);
  });

  it('six magazine rounds fit along a side', () => {
    expect(pipsThatFit('right')).toBeGreaterThanOrEqual(6);
    expect(pipsThatFit('left')).toBeGreaterThanOrEqual(6);
  });
});

describe('segmentSpans', () => {
  it('the swarm’s arc splits into three salvo segments, the gap apart, filling the span', () => {
    const spans = segmentSpans('left', 3);
    const [bottom, top] = sideSpan('left');
    expect(spans).toHaveLength(3);
    expect(spans[0]?.[0]).toBe(bottom);
    expect(spans[2]?.[1]).toBeCloseTo(top, 9);
    const gapDegrees = (spans[1]?.[0] ?? 0) - (spans[0]?.[1] ?? 0);
    expect(((gapDegrees * Math.PI) / 180) * RING.radius).toBeCloseTo(RING.gap, 9);
  });
});
