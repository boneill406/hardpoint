import { describe, expect, it } from 'vitest';
import { clipToCircle } from '../../src/ui/aimLineClip';

const center = { x: 100, y: 100 };

describe('clipToCircle (the aim line stops at the inner circle)', () => {
  it('a line into the reticle stops on its circle', () => {
    const clipped = clipToCircle([{ x: 0, y: 100 }, center], center, 15);
    expect(clipped).toHaveLength(2);
    expect(clipped[1]?.x).toBeCloseTo(85, 9);
    expect(clipped[1]?.y).toBeCloseTo(100, 9);
  });

  it('an arc stops at the segment where it first comes inside', () => {
    const arc = [
      { x: 0, y: 100 },
      { x: 50, y: 40 },
      { x: 90, y: 90 },
      { x: 100, y: 100 },
    ];
    const clipped = clipToCircle(arc, center, 15);
    expect(clipped.slice(0, 2)).toEqual(arc.slice(0, 2));
    const end = clipped.at(-1) ?? center;
    expect(Math.hypot(end.x - 100, end.y - 100)).toBeCloseTo(15, 9);
  });

  it('a line that stays outside is unchanged; one starting inside is dropped', () => {
    const outside = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ];
    expect(clipToCircle(outside, center, 15)).toEqual(outside);
    expect(clipToCircle([center, { x: 300, y: 300 }], center, 15)).toEqual([]);
    expect(clipToCircle([], center, 15)).toEqual([]);
  });
});
