import { describe, expect, it } from 'vitest';
import {
  RING,
  along,
  arcPath,
  pipLayout,
  pipsThatFit,
  pointAt,
  separatorAngles,
  sideSpan,
  tickAngles,
  type PipSpot,
} from '../../src/ui/ringGeometry';

const CENTER = { x: 22, y: 22 };

/** Straight-line distance between two spots (px). */
function gap(a: PipSpot | undefined, b: PipSpot | undefined): number {
  if (a === undefined || b === undefined) {
    return 0;
  }
  const p = pointAt(CENTER, a.radius, a.angle);
  const q = pointAt(CENTER, b.radius, b.angle);
  return Math.hypot(p.x - q.x, p.y - q.y);
}

describe('sideSpan', () => {
  it('each side arc spans the ring setting, starting at its bottom end', () => {
    const [rightFrom, rightTo] = sideSpan('right');
    expect(rightFrom - rightTo).toBe(RING.span);
    expect(rightFrom).toBeGreaterThan(0); // below the horizontal (y down)
    const [leftFrom, leftTo] = sideSpan('left');
    expect(leftTo - leftFrom).toBe(RING.span);
    expect(leftFrom).toBeLessThan(180);
  });

  it('the bottom gap runs between the arcs’ bottom ends, wider than the top gap', () => {
    const [from, to] = sideSpan('bottom');
    expect(from).toBe(sideSpan('left')[0]);
    expect(to).toBe(sideSpan('right')[0]);
    const topGap = sideSpan('left')[1] - 360 - sideSpan('right')[1];
    expect(Math.abs(from - to)).toBeGreaterThan(Math.abs(topGap));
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
  it('half way along the right arc is just above three o’clock (the arcs are raised)', () => {
    expect(along(sideSpan('right'), 0.5)).toBeCloseTo(-RING.lift, 9);
  });
});

describe('pipLayout', () => {
  it('a side’s pips never touch and sit outside its arc', () => {
    const spots = pipLayout('right', 6);
    expect(gap(spots[0], spots[1])).toBeGreaterThan(RING.pipRadius * 2 + 2);
    for (const spot of spots) {
      expect(spot.radius - RING.pipRadius).toBeGreaterThan(RING.radius + 2);
    }
  });

  it('six magazine rounds fit in one row inside the span', () => {
    expect(pipsThatFit('right')).toBeGreaterThanOrEqual(6);
    const [from, to] = sideSpan('right');
    for (const spot of pipLayout('right', 6)) {
      expect(spot.angle).toBeLessThanOrEqual(from);
      expect(spot.angle).toBeGreaterThanOrEqual(to);
    }
  });

  it('three utility pips sit under the bottom gap, clear of the separators and the arcs’ ends', () => {
    const spots = pipLayout('bottom', 3);
    expect(spots[1]?.angle).toBeCloseTo(90, 9);
    expect(spots[0]?.radius).toBe(RING.bottomPipRing);
    expect(gap(spots[0], spots[1])).toBeGreaterThan(RING.bottomPipRadius * 2 + 1.5);
    const pipEdge = RING.bottomPipRadius + 0.8;
    const [left, right] = separatorAngles();
    // Nearest point of each separator stroke to the outer pips, with the stroke's half-width.
    for (const [pip, separator] of [
      [spots[0], left],
      [spots[2], right],
    ] as const) {
      const from = { angle: separator, radius: RING.separator.inner };
      const to = { angle: separator, radius: RING.separator.outer };
      const nearest = Math.min(
        gap(pip, from),
        gap(pip, to),
        gap(pip, { angle: separator, radius: pip?.radius ?? 0 }),
      );
      expect(nearest).toBeGreaterThan(pipEdge + 0.75 + 0.5);
    }
  });

  it('the separators clear the arcs’ rounded ends (with their dark edge)', () => {
    const [left, right] = separatorAngles();
    const [leftEnd, rightEnd] = sideSpan('bottom');
    const arcCap = 4.5 / 2;
    expect(
      gap({ angle: left, radius: RING.separator.inner }, { angle: leftEnd, radius: RING.radius }),
    ).toBeGreaterThan(arcCap + 0.75);
    expect(
      gap({ angle: right, radius: RING.separator.inner }, { angle: rightEnd, radius: RING.radius }),
    ).toBeGreaterThan(arcCap + 0.75);
  });

  it('none for no rounds', () => {
    expect(pipLayout('left', 0)).toEqual([]);
  });
});

describe('tickAngles', () => {
  it('the swarm’s 18 ticks run the whole span, one row', () => {
    const ticks = tickAngles('left', 18);
    const [from, to] = sideSpan('left');
    expect(ticks).toHaveLength(18);
    expect(ticks[0]).toBe(from);
    expect(ticks[17]).toBeCloseTo(to, 9);
  });
});
