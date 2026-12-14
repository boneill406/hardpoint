import { describe, expect, it } from 'vitest';
import { lobArc, rangedAimPoint } from '../../src/app/padAim';
import { Vec2 } from '../../src/sim/core/Vec2';

const FLOOR = { halfWidth: 20, halfDepth: 15 };
const ARC = { launchHeight: 1, apex: 4, minRange: 5, maxRange: 20 };

describe('rangedAimPoint', () => {
  it('aims the range out along the stick when the walls are far', () => {
    const point = rangedAimPoint(Vec2.ZERO, new Vec2(0, 2), 8, FLOOR);
    expect(point.x).toBeCloseTo(0, 9);
    expect(point.z).toBeCloseTo(8, 9);
  });

  it('stops short of a wall, half a unit inside it', () => {
    const point = rangedAimPoint(new Vec2(16, 0), new Vec2(1, 0), 10, FLOOR);
    expect(point.x).toBeCloseTo(19.5, 9);
  });

  it('on a diagonal, stops at whichever wall comes first', () => {
    const point = rangedAimPoint(new Vec2(0, 12), new Vec2(1, 1), 18, FLOOR);
    expect(point.z).toBeCloseTo(14.5, 9);
    expect(point.x).toBeCloseTo(2.5, 9);
  });
});

describe('lobArc', () => {
  it('starts at the launch height and comes down at the aim point', () => {
    const arc = lobArc(Vec2.ZERO, new Vec2(0, 12), ARC, 8);
    expect(arc).toHaveLength(9);
    expect(arc[0]?.height).toBeCloseTo(1, 9);
    expect(arc[8]?.point.z).toBeCloseTo(12, 9);
    expect(arc[8]?.height).toBeCloseTo(0, 9);
  });

  it('peaks near the apex midway', () => {
    const arc = lobArc(Vec2.ZERO, new Vec2(0, 12), ARC, 8);
    expect(arc[4]?.height).toBeCloseTo(4, 9);
  });

  it('holds the landing to the weapon range, as the sim does', () => {
    expect(lobArc(Vec2.ZERO, new Vec2(0, 2), ARC).at(-1)?.point.z).toBeCloseTo(5, 9);
    expect(lobArc(Vec2.ZERO, new Vec2(0, 40), ARC).at(-1)?.point.z).toBeCloseTo(20, 9);
  });
});
