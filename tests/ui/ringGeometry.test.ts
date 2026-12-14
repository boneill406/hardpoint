import { describe, expect, it } from 'vitest';
import {
  RING,
  along,
  arcPath,
  pipAngles,
  pointAt,
  sideSpan,
  wedgePath,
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

describe('pipAngles', () => {
  it('six magazine pips spread along the arc from its bottom end', () => {
    const angles = pipAngles('right', 6);
    expect(angles).toHaveLength(6);
    expect(angles[0]).toBeGreaterThan(angles[5] ?? 0); // bottom (larger angle) first
  });

  it('a few pips bunch in the middle, no further apart than the cap', () => {
    const angles = pipAngles('bottom', 3);
    expect(angles[1]).toBeCloseTo(90, 9);
    expect(Math.abs((angles[1] ?? 0) - (angles[0] ?? 0))).toBeLessThanOrEqual(RING.maxPipStep);
  });

  it('one pip sits in the middle; none for no rounds', () => {
    expect(pipAngles('bottom', 1)).toEqual([90]);
    expect(pipAngles('left', 0)).toEqual([]);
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
