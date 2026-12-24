import { describe, expect, it } from 'vitest';
import {
  CONCRETE_LOOK,
  chip,
  chipSize,
  prism,
  profileOf,
} from '../../../src/render/views/concrete/concreteShape';
import { at, subdivide, type Soup } from '../../../src/render/views/wreck/subdivide';

type Vec3 = [number, number, number];

const vertex = (soup: Soup, v: number): Vec3 => [
  at(soup.positions, v * 3),
  at(soup.positions, v * 3 + 1),
  at(soup.positions, v * 3 + 2),
];

const normalOf = (soup: Soup, v: number): Vec3 => [
  at(soup.normals, v * 3),
  at(soup.normals, v * 3 + 1),
  at(soup.normals, v * 3 + 2),
];

function windingNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const barrier = (): Soup => prism(profileOf('concreteBarrier', 0.6, 0.9), 2.4);

describe('concrete shape', () => {
  it.each(['concreteBarrier', 'concreteWall'] as const)(
    "every face of a %s is wound clockwise from outside, Babylon's front, its normal pointing out",
    (kind) => {
      const profile = profileOf(kind, 0.6, 0.9);
      const soup = prism(profile, 2);
      const middle: Vec3 = [0, profile.reduce((sum, [, y]) => sum + y, 0) / profile.length, 0];
      for (let t = 0; t < soup.indices.length; t += 3) {
        const [i, j, k] = [at(soup.indices, t), at(soup.indices, t + 1), at(soup.indices, t + 2)];
        const [a, b, c] = [vertex(soup, i), vertex(soup, j), vertex(soup, k)];
        const normal = normalOf(soup, i);
        expect(dot(windingNormal(a, b, c), normal)).toBeLessThan(0);
        const fromMiddle = [0, 1, 2].map(
          (n) => ((a[n] ?? 0) + (b[n] ?? 0) + (c[n] ?? 0)) / 3 - (middle[n] ?? 0),
        ) as Vec3;
        expect(dot(fromMiddle, normal)).toBeGreaterThan(0);
      }
    },
  );

  it('has no floor face', () => {
    const soup = barrier();
    for (let v = 0; v < soup.groups.length; v++) {
      expect(normalOf(soup, v)[1]).toBeGreaterThan(-0.99);
    }
  });

  it('a barrier is a Jersey: narrower at the top than its foot', () => {
    const profile = profileOf('concreteBarrier', 0.6, 0.9);
    const top = Math.max(...profile.filter(([, y]) => y >= 0.89).map(([z]) => Math.abs(z)));
    expect(top).toBeLessThan(0.3 * 0.6);
    expect(Math.max(...profile.map(([, y]) => y))).toBeCloseTo(0.9);
  });

  it('a chip pushes the face in where struck and lightens it', () => {
    const soup = subdivide(barrier(), CONCRETE_LOOK.maxEdge);
    for (let v = 0; v < soup.groups.length; v++) {
      CONCRETE_LOOK.color.forEach((value, k) => (soup.colors[v * 4 + k] = value));
    }
    const before = soup.positions.slice();
    const colorsBefore = soup.colors.slice();
    // The end face, at x = 1.2, struck at gun height.
    chip(soup, [1.2, 0.5, 0], [-1, 0, 0], 40, { axis: 0, half: 1.2 });
    let pushed = 0;
    let lighter = 0;
    for (let v = 0; v < soup.groups.length; v++) {
      const moved = at(before, v * 3) - at(soup.positions, v * 3);
      if (moved > 1e-6) {
        pushed += 1;
        if (at(soup.colors, v * 4) > at(colorsBefore, v * 4)) {
          lighter += 1;
        }
      }
      // Only ever inward.
      expect(at(soup.positions, v * 3)).toBeLessThanOrEqual(at(before, v * 3) + 1e-9);
    }
    expect(pushed).toBeGreaterThan(0);
    expect(lighter).toBe(pushed);
  });

  it('never chips through the middle, however hard and often it is hit', () => {
    const soup = subdivide(barrier(), CONCRETE_LOOK.maxEdge);
    const before = soup.positions.slice();
    const half = 0.3;
    for (let n = 0; n < 30; n++) {
      chip(soup, [0, 0.5, half], [0, 0, -1], 200, { axis: 2, half });
    }
    for (let v = 0; v < soup.groups.length; v++) {
      const original = at(before, v * 3 + 2);
      if (original > 0) {
        const floor = Math.min(original, half * 0.15);
        expect(at(soup.positions, v * 3 + 2)).toBeGreaterThanOrEqual(floor - 1e-9);
      }
    }
  });

  it('chips grow with damage within their bounds', () => {
    const small = chipSize(1);
    const big = chipSize(60);
    const huge = chipSize(10_000);
    expect(small.depth).toBe(CONCRETE_LOOK.depth.least);
    expect(big.depth).toBeGreaterThan(small.depth);
    expect(big.radius).toBeGreaterThan(small.radius);
    expect(huge.depth).toBe(CONCRETE_LOOK.depth.most);
    expect(huge.radius).toBe(CONCRETE_LOOK.radius.most);
  });
});
