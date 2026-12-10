import { describe, expect, it } from 'vitest';
import { insideFloor, lobLanding, outsideBox } from '../../../src/sim/combat/landing';
import { Vec2 } from '../../../src/sim/core/Vec2';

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

  it('a landing on top of a crate drops off its nearest edge; elsewhere it is unchanged', () => {
    const crate = { center: new Vec2(0, 10), heading: 0, width: 2, depth: 2 };
    // 0.3 past its near face (z = 9), 0.8 from its side: out the near side.
    const near = outsideBox(new Vec2(0.2, 9.3), crate, 0.1);
    expect(near.x).toBeCloseTo(0.2, 9);
    expect(near.z).toBeCloseTo(8.9, 9);
    expect(outsideBox(new Vec2(0, 7), crate, 0.1)).toEqual(new Vec2(0, 7));
  });
});
