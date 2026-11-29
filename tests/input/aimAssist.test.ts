import { describe, expect, it } from 'vitest';
import { aimAssistTurn } from '../../src/input/aimAssist';
import { degToRad } from '../../src/sim/core/angles';
import { Vec2 } from '../../src/sim/core/Vec2';

const DEF = { cone: degToRad(8), range: 22, pullRate: 1 };
const at = (deg: number, distance: number) => Vec2.fromHeading(degToRad(deg)).scale(distance);

describe('aimAssistTurn', () => {
  it('pulls toward a visible enemy just off the aim, capped by the pull rate', () => {
    const turn = aimAssistTurn(0, Vec2.ZERO, [{ position: at(5, 10), visible: true }], DEF, 0.05);
    expect(turn).toBeCloseTo(0.05, 9);
  });

  it('when nearly on target it closes the small gap exactly (no overshoot)', () => {
    const turn = aimAssistTurn(0, Vec2.ZERO, [{ position: at(1, 10), visible: true }], DEF, 0.1);
    expect(turn).toBeCloseTo(degToRad(1), 9);
  });

  it('ignores enemies outside the cone, out of range, or behind cover', () => {
    expect(aimAssistTurn(0, Vec2.ZERO, [{ position: at(20, 10), visible: true }], DEF, 0.1)).toBe(
      0,
    );
    expect(aimAssistTurn(0, Vec2.ZERO, [{ position: at(3, 30), visible: true }], DEF, 0.1)).toBe(0);
    expect(aimAssistTurn(0, Vec2.ZERO, [{ position: at(3, 10), visible: false }], DEF, 0.1)).toBe(
      0,
    );
  });

  it('of two in the cone, pulls toward the one nearest the aim line', () => {
    const turn = aimAssistTurn(
      0,
      Vec2.ZERO,
      [
        { position: at(-6, 10), visible: true },
        { position: at(2, 15), visible: true },
      ],
      { ...DEF, pullRate: 10 },
      0.1,
    );
    expect(turn).toBeCloseTo(degToRad(2), 9);
  });
});
