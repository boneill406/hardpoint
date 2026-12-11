import { describe, expect, it } from 'vitest';
import { hullInCone, insideCone, type Cone } from '../../../src/sim/combat/cone';
import { degToRad } from '../../../src/sim/core/angles';
import { Vec2 } from '../../../src/sim/core/Vec2';

const CONE: Cone = { nozzle: Vec2.ZERO, heading: 0, range: 6, angle: degToRad(25) };
const LONG_HULL = { length: 4, width: 1.4 };

describe('flame cone', () => {
  it('a point is inside within range and half the angle of the center line', () => {
    expect(insideCone(CONE, new Vec2(0, 5.9))).toBe(true);
    expect(insideCone(CONE, new Vec2(0, 6.1))).toBe(false);
    const edge = Vec2.fromHeading(degToRad(12)).scale(4);
    const outside = Vec2.fromHeading(degToRad(13)).scale(4);
    expect(insideCone(CONE, edge)).toBe(true);
    expect(insideCone(CONE, outside)).toBe(false);
  });

  it('finds a hull whose near corner is outside the cone but whose far end is in it', () => {
    // Pointing along the flame, off to the right: its corner nearest the nozzle is ~42°
    // off the line (the old nearest-point test missed it), its far end ~10° off.
    const transform = { position: new Vec2(1.6, 3), heading: 0 };
    const touch = hullInCone(LONG_HULL, transform, CONE);
    expect(touch).toBeDefined();
    expect(touch !== undefined && insideCone(CONE, touch)).toBe(true);
  });

  it('a hull straddling the center line is found at its near face', () => {
    const transform = { position: new Vec2(0, 4), heading: Math.PI / 2 };
    const touch = hullInCone(LONG_HULL, transform, CONE);
    expect(touch?.z).toBeCloseTo(4 - LONG_HULL.width / 2, 6);
  });

  it('a hull beside the cone, or beyond its range, is clear of it', () => {
    expect(hullInCone(LONG_HULL, { position: new Vec2(4, 3), heading: 0 }, CONE)).toBeUndefined();
    expect(
      hullInCone(LONG_HULL, { position: new Vec2(0, 7), heading: Math.PI / 2 }, CONE),
    ).toBeUndefined();
  });
});
