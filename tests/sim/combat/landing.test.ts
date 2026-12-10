import { describe, expect, it } from 'vitest';
import {
  arcHeight,
  firstBlockingBox,
  insideFloor,
  lobLanding,
} from '../../../src/sim/combat/landing';
import { Vec2 } from '../../../src/sim/core/Vec2';

/** The grenade launcher's arc: from 0.85 u down to 0.1, 2 u extra at mid-flight. */
const ARC = { launchHeight: 0.85, landHeight: 0.1, apex: 2 };

function box(
  z: number,
  height: number,
  x = 0,
): {
  center: Vec2;
  heading: number;
  width: number;
  depth: number;
  height: number;
} {
  return { center: new Vec2(x, z), heading: 0, width: 1.5, depth: 1.5, height };
}

describe('lob landing', () => {
  it('lands at the aim point along the shot, within range', () => {
    expect(lobLanding(Vec2.ZERO, 0, new Vec2(0, 9), 4, 14)).toEqual(new Vec2(0, 9));
    expect(lobLanding(Vec2.ZERO, 0, new Vec2(0, 2), 4, 14)).toEqual(new Vec2(0, 4));
    expect(lobLanding(Vec2.ZERO, 0, new Vec2(0, 30), 4, 14)).toEqual(new Vec2(0, 14));
    expect(lobLanding(Vec2.ZERO, 0, undefined, 4, 14)).toEqual(new Vec2(0, 14));
  });

  it('stays inside the walls', () => {
    expect(insideFloor(new Vec2(25, -3), 20, 15, 0.5)).toEqual(new Vec2(19.5, -3));
  });

  it('the arc starts at the tube, peaks at mid-flight and ends on the floor', () => {
    expect(arcHeight(ARC, 0)).toBeCloseTo(0.85, 9);
    expect(arcHeight(ARC, 0.5)).toBeCloseTo(0.475 + 2, 9);
    expect(arcHeight(ARC, 1)).toBeCloseTo(0.1, 9);
  });
});

describe('cover in a lob’s way', () => {
  it('clears a crate (1.1 u) mid-flight', () => {
    expect(firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(5, 1.1)], ARC, 0.15)).toBeUndefined();
  });

  it('a pillar (2.5 u) stops it at the near face, which faces back at the shooter', () => {
    const hit = firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(5, 2.5)], ARC, 0.15);
    expect(hit?.fraction).toBeCloseTo((5 - 0.75 - 0.15) / 10, 9);
    expect(hit?.normal.z).toBeCloseTo(-1, 9);
  });

  it('a crate it would come down on (or just behind) stops it at the near face', () => {
    const on = firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(10, 1.1)], ARC, 0.15);
    expect(on?.fraction).toBeCloseTo((10 - 0.9) / 10, 9);
    // Just behind: the arc is already low as it passes over.
    const behind = firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(9, 1.1)], ARC, 0.15);
    expect(behind).toBeDefined();
  });

  it('a crate just in front of the tube stops it there too', () => {
    expect(firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(1, 1.1)], ARC, 0.15)).toBeDefined();
  });

  it('a barrel already against cover is stopped at once', () => {
    const hit = firstBlockingBox(new Vec2(0, 4.2), new Vec2(0, 14), [box(5, 2.5)], ARC, 0.15);
    expect(hit?.fraction).toBe(0);
    expect(hit?.normal.z).toBeCloseTo(-1, 9);
  });

  it('cover off to the side is ignored, and the nearest blocker wins', () => {
    expect(
      firstBlockingBox(Vec2.ZERO, new Vec2(0, 10), [box(5, 2.5, 3)], ARC, 0.15),
    ).toBeUndefined();
    const hit = firstBlockingBox(Vec2.ZERO, new Vec2(0, 12), [box(8, 2.5), box(5, 2.5)], ARC, 0.15);
    expect(hit?.fraction).toBeCloseTo((5 - 0.9) / 12, 9);
  });
});
