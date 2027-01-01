import { describe, expect, it } from 'vitest';
import { KEYBOARD_BINDINGS, LOOK_AIM, LOOK_KEYBOARD_BINDINGS } from '../../src/input/bindings';
import { keyboardIntent } from '../../src/input/keyboardMapping';
import { LookAim } from '../../src/input/LookAim';
import { moveFacing } from '../../src/input/moveFacing';
import { Vec2 } from '../../src/sim/core/Vec2';

const LIMITS = { min: 4, max: 14 };
const rangeAt = (y: number): number => 9 + 10 * y;
const STILL = { turn: 0, range: 0, pointer: undefined };

describe('LookAim', () => {
  it('a tap right nudges the aim clockwise by under a degree; holding swings it fast', () => {
    const aim = new LookAim(LOOK_AIM);
    aim.update({ ...STILL, turn: 1 }, LIMITS, 1 / 60, rangeAt);
    expect(aim.heading).toBeGreaterThan(0);
    expect(aim.heading).toBeLessThan(Math.PI / 180);
    for (let i = 0; i < 60; i++) aim.update({ ...STILL, turn: 1 }, LIMITS, 1 / 60, rangeAt);
    const before = aim.heading;
    aim.update({ ...STILL, turn: 1 }, LIMITS, 1 / 60, rangeAt);
    expect((aim.heading - before) * 60).toBeCloseTo(LOOK_AIM.fastTurn);
  });

  it('up sends lobs farther, down nearer, within what the weapon reaches', () => {
    const aim = new LookAim(LOOK_AIM);
    aim.update({ ...STILL, range: 1 }, LIMITS, 5, rangeAt);
    expect(aim.range).toBe(14);
    aim.update({ ...STILL, range: -1 }, LIMITS, 5, rangeAt);
    expect(aim.range).toBe(4);
  });

  it('a dragged finger turns the look by its travel, whatever the frame rate, and sets the lob range', () => {
    const aim = new LookAim(LOOK_AIM);
    aim.update({ ...STILL, drag: { x: 100, y: 20 } }, LIMITS, 1 / 30, rangeAt);
    expect(aim.heading).toBeCloseTo(100 * LOOK_AIM.drag.turn);
    expect(aim.range).toBeCloseTo(10 + 20 * LOOK_AIM.drag.range);
    aim.update({ ...STILL, drag: { x: 0, y: 900 } }, LIMITS, 1 / 120, rangeAt);
    expect(aim.range).toBe(LIMITS.max);
  });

  it('turns faster the farther the cursor is from the middle, and not at all in the still zone', () => {
    const turned = (x: number): number => {
      const aim = new LookAim(LOOK_AIM);
      aim.update({ ...STILL, pointer: { x, y: 0 } }, LIMITS, 0.1, rangeAt);
      return aim.heading;
    };
    expect(turned(0.05)).toBeCloseTo(0);
    expect(turned(0.3)).toBeGreaterThan(0);
    expect(turned(0.7)).toBeGreaterThan(2 * turned(0.3));
    expect(turned(-0.7)).toBeCloseTo(-turned(0.7));
  });

  it("the pad's stick turns faster the harder it is pushed, full speed at the edge, with no ramp", () => {
    const turned = (stick: number): number => {
      const aim = new LookAim(LOOK_AIM);
      aim.update({ ...STILL, stick }, LIMITS, 0.1, rangeAt);
      return aim.heading;
    };
    expect(turned(1)).toBeCloseTo(LOOK_AIM.fastTurn * 0.1);
    expect(turned(0.5)).toBeGreaterThan(0);
    expect(turned(0.5)).toBeLessThan(turned(1) / 2);
    expect(turned(-1)).toBeCloseTo(-turned(1));
    expect(turned(0)).toBe(0);
  });

  it("set by hand, a lob goes to the ground at the cursor's height, within its reach", () => {
    const aim = new LookAim(LOOK_AIM);
    const at = (y: number): number => {
      aim.update({ ...STILL, pointer: { x: 0, y } }, LIMITS, 1 / 60, rangeAt);
      return aim.range;
    };
    expect(at(0.9)).toBe(14);
    expect(at(0)).toBeCloseTo(9);
    expect(at(-0.9)).toBe(4);
  });
});

describe('look bindings', () => {
  const read = (key: string, bindings = LOOK_KEYBOARD_BINDINGS) =>
    keyboardIntent(
      { keys: new Set([key]), mouseButtons: new Set(), aimPoint: undefined },
      bindings,
    );

  it('arrows look instead of driving; overhead they still drive', () => {
    expect(read('ArrowLeft')).toMatchObject({ drive: { turn: 0 }, look: { turn: -1 } });
    expect(read('ArrowUp')).toMatchObject({ drive: { throttle: 0 }, look: { range: 1 } });
    expect(read('KeyW')).toMatchObject({ drive: { throttle: 1 }, look: { range: 0 } });
    expect(read('ArrowLeft', KEYBOARD_BINDINGS).look).toBeUndefined();
  });
});

describe('moveFacing', () => {
  it('forward walks where the camera faces, and right is to its right', () => {
    const facingRight = Math.PI / 2;
    const ahead = moveFacing(new Vec2(0, 1), facingRight);
    expect([ahead.x, ahead.z].map((n) => Math.round(n))).toEqual([1, 0]);
    const right = moveFacing(new Vec2(1, 0), facingRight);
    expect(right.z).toBeCloseTo(-1);
  });
});
