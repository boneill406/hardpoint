import { describe, expect, it } from 'vitest';
import { jaggedLine } from '../../src/render/vfx/jaggedLine';

const FROM = { x: 0, y: 1, z: 0 };
const TO = { x: 2, y: 1, z: 0 };

describe('jaggedLine', () => {
  it('keeps its ends and, with no jitter, runs straight and evenly', () => {
    const points = jaggedLine(FROM, TO, 5, 0.2, () => 0.5);
    expect(points).toHaveLength(5);
    expect(points[0]).toEqual(FROM);
    expect(points[4]).toEqual(TO);
    expect(points[2]?.x).toBeCloseTo(1, 9);
  });

  it('never strays further than the jitter from the straight line', () => {
    let seed = 7;
    const random = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const { y, z } of jaggedLine(FROM, TO, 9, 0.15, random)) {
      expect(Math.abs(y - 1)).toBeLessThanOrEqual(0.15);
      expect(Math.abs(z)).toBeLessThanOrEqual(0.15);
    }
  });
});
