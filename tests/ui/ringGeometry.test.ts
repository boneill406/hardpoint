import { describe, expect, it } from 'vitest';
import {
  RING,
  along,
  arcPath,
  pipLayout,
  pointAt,
  sideSpan,
  wedgePath,
  type PipSpot,
} from '../../src/ui/ringGeometry';

const CENTER = { x: 22, y: 22 };

describe('sideSpan', () => {
  it('each side arc spans the ring setting, starting at its bottom end', () => {
    const [rightFrom, rightTo] = sideSpan('right');
    expect(rightFrom - rightTo).toBe(RING.span);
    expect(rightFrom).toBeGreaterThan(0); // below the horizontal (y down)
    const [leftFrom, leftTo] = sideSpan('left');
    expect(leftTo - leftFrom).toBe(RING.span);
    expect(leftFrom).toBeLessThan(180); // bottom-left
  });

  it('the bottom span sits in the gap under the ring, clear of both arcs', () => {
    const [from, to] = sideSpan('bottom');
    expect(from).toBeLessThan(sideSpan('left')[0]);
    expect(to).toBeGreaterThan(sideSpan('right')[0]);
  });
});

describe('pointAt', () => {
  it('90° is straight down on screen', () => {
    const point = pointAt(CENTER, 10, 90);
    expect(point.x).toBeCloseTo(22, 9);
    expect(point.y).toBeCloseTo(32, 9);
  });
});

describe('arcPath', () => {
  it('sweeps clockwise when the angle grows, counterclockwise when it shrinks', () => {
    expect(arcPath(CENTER, 10, 0, 90)).toContain(' 0 0 1 ');
    expect(arcPath(CENTER, 10, 90, 0)).toContain(' 0 0 0 ');
  });
});

describe('along', () => {
  it('a half-full right arc ends at three o’clock', () => {
    expect(along(sideSpan('right'), 0.5)).toBeCloseTo(0, 9);
  });
});

describe('pipLayout', () => {
  /** Straight-line distance between two pips (px). */
  const gap = (a: PipSpot | undefined, b: PipSpot | undefined): number => {
    if (a === undefined || b === undefined) {
      return 0;
    }
    const p = pointAt(CENTER, a.radius, a.angle);
    const q = pointAt(CENTER, b.radius, b.angle);
    return Math.hypot(p.x - q.x, p.y - q.y);
  };

  it('pips never touch: neighbours are at least two pip widths apart', () => {
    const spots = pipLayout('bottom', 3);
    expect(gap(spots[0], spots[1])).toBeGreaterThan(RING.pipRadius * 2 + 2);
    expect(gap(spots[1], spots[2])).toBeGreaterThan(RING.pipRadius * 2 + 2);
  });

  it('they sit outside the arcs, clear of the ring', () => {
    for (const spot of pipLayout('right', 6)) {
      expect(spot.radius - RING.pipRadius).toBeGreaterThan(RING.radius + 2);
    }
  });

  it("a six-round magazine fits in one row along the side's span", () => {
    const spots = pipLayout('right', 6);
    expect(new Set(spots.map((spot) => spot.radius)).size).toBe(1);
    const [from, to] = sideSpan('right');
    for (const spot of spots) {
      expect(spot.angle).toBeLessThanOrEqual(from);
      expect(spot.angle).toBeGreaterThanOrEqual(to);
    }
  });

  it("the swarm's 18 rounds go in three rows of six, further out each row", () => {
    const radii = pipLayout('left', 18).map((spot) => spot.radius);
    expect(new Set(radii).size).toBe(3);
    expect(radii.filter((radius) => radius === RING.pipRing)).toHaveLength(6);
  });

  it('three mines centre under the ring; none for no charges', () => {
    expect(pipLayout('bottom', 3)[1]?.angle).toBeCloseTo(90, 9);
    expect(pipLayout('left', 0)).toEqual([]);
  });
});

describe('wedgePath', () => {
  it('draws a partial pip, none for empty or full', () => {
    expect(wedgePath(CENTER, 2, 0.25)).toMatch(/^M /);
    expect(wedgePath(CENTER, 2, 0)).toBeUndefined();
    expect(wedgePath(CENTER, 2, 1)).toBeUndefined();
  });

  it('past half way it takes the large arc', () => {
    expect(wedgePath(CENTER, 2, 0.75)).toContain(' 0 1 1 ');
    expect(wedgePath(CENTER, 2, 0.25)).toContain(' 0 0 1 ');
  });
});
