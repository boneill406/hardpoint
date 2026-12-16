import { describe, expect, it } from 'vitest';
import type { Point3 } from '../../../src/render/views/tank/convexLoft';
import { bendLeg } from '../../../src/render/views/walker/legIk';

const distance = (a: Point3, b: Point3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const FORWARD: Point3 = [0, 0, 1];

describe('bendLeg', () => {
  it('keeps both bones their length and the ankle where it was asked to be', () => {
    const hip: Point3 = [0.3, 1.05, 0];
    for (const ankle of [
      [0.3, 0.15, 0],
      [0.5, 0.15, 0.6],
      [0.2, 0.4, -0.5],
    ] as Point3[]) {
      const leg = bendLeg(hip, ankle, 0.6, 0.65, FORWARD);
      expect(distance(hip, leg.knee)).toBeCloseTo(0.6, 9);
      expect(distance(leg.knee, leg.ankle)).toBeCloseTo(0.65, 9);
      expect(distance(leg.ankle, ankle)).toBeLessThan(1e-9);
    }
  });

  it('bends the knee the way it is told', () => {
    const { knee } = bendLeg([0, 1, 0], [0, 0.1, 0], 0.6, 0.6, FORWARD);
    expect(knee[2]).toBeGreaterThan(0.2);
    expect(knee[0]).toBeCloseTo(0, 9);
  });

  it('out of reach, it stretches toward the ankle without breaking', () => {
    const leg = bendLeg([0, 1, 0], [0, 0, 3], 0.6, 0.6, FORWARD);
    expect(distance([0, 1, 0], leg.knee)).toBeCloseTo(0.6, 9);
    expect(distance(leg.knee, leg.ankle)).toBeCloseTo(0.6, 9);
    expect([...leg.knee, ...leg.ankle].every(Number.isFinite)).toBe(true);
  });
});
