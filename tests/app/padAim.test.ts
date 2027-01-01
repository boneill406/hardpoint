import { describe, expect, it } from 'vitest';
import { aimLinePlan, arcPoints, rangedAimPoint } from '../../src/app/padAim';
import { Vec2 } from '../../src/sim/core/Vec2';

const FLOOR = { halfWidth: 20, halfDepth: 15 };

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

describe('aimLinePlan', () => {
  it('direct-fire weapons share one straight line; each lobbed weapon gets its own arc', () => {
    const plan = aimLinePlan([
      { slot: 'primary', places: false, lobbed: false },
      { slot: 'secondary', places: false, lobbed: true },
      { slot: 'utility', places: false, lobbed: true },
    ]);
    expect(plan).toEqual([
      { lobbed: false, slots: ['primary'] },
      { lobbed: true, slots: ['secondary'] },
      { lobbed: true, slots: ['utility'] },
    ]);
  });

  it('the slice loadout (cannon, MG, mines) is one straight line for both guns', () => {
    const plan = aimLinePlan([
      { slot: 'primary', places: false, lobbed: false },
      { slot: 'secondary', places: false, lobbed: false },
      { slot: 'utility', places: true, lobbed: false },
    ]);
    expect(plan).toEqual([{ lobbed: false, slots: ['primary', 'secondary'] }]);
  });

  it("a walker's two arms each get a line, straight or lobbed (P48)", () => {
    const plan = aimLinePlan([
      { slot: 'primary', places: false, lobbed: false, apart: true },
      { slot: 'secondary', places: false, lobbed: false, apart: true },
    ]);
    expect(plan).toEqual([
      { lobbed: false, slots: ['primary'] },
      { lobbed: false, slots: ['secondary'] },
    ]);
  });
});

describe('arcPoints', () => {
  const preview = {
    origin: Vec2.ZERO,
    landing: new Vec2(0, 12),
    flightTime: 0.6,
    shape: { launchHeight: 1, landHeight: 0.2, apex: 4 },
  };

  it('leaves the tube at launch height and comes down at the landing', () => {
    const arc = arcPoints(preview, undefined, 8);
    expect(arc).toHaveLength(9);
    expect(arc[0]?.height).toBeCloseTo(1, 9);
    expect(arc[8]?.point.z).toBeCloseTo(12, 9);
    expect(arc[8]?.height).toBeCloseTo(0.2, 9);
  });

  it('rises by the apex midway', () => {
    expect(arcPoints(preview, undefined, 8)[4]?.height).toBeCloseTo(0.6 + 4, 9);
  });

  it("starts at a tilted gun's drawn muzzle and joins the sim's arc by half way", () => {
    const arc = arcPoints(preview, { height: 1.5, setback: 0.4, pitch: 0 }, 8);
    expect(arc[0]?.height).toBeCloseTo(1.5, 9);
    expect(arc[0]?.point.z).toBeCloseTo(-0.4, 9);
    expect(arc[4]?.point.z).toBeCloseTo(6, 9);
    expect(arc[4]?.height).toBeCloseTo(0.6 + 4, 9);
  });
});
