import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { Hazard } from '../../../src/sim/hazards/Hazard';

const PATCH = { radius: 0.9, seconds: 4, perSecond: 12 };

describe('Hazard (fire patch)', () => {
  it('burns down and reports when it is out', () => {
    const patch = new Hazard(Vec2.ZERO, PATCH, undefined, 1);
    expect(patch.step(3.9)).toBe(false);
    expect(patch.strength).toBeCloseTo(0.1 / 4, 6);
    expect(patch.step(0.1)).toBe(true);
    expect(patch.alight).toBe(false);
  });

  it('fresh fuel gives it its full time again', () => {
    const patch = new Hazard(Vec2.ZERO, PATCH, undefined, 1);
    patch.step(3);
    patch.refresh();
    expect(patch.secondsLeft).toBe(4);
    expect(patch.strength).toBe(1);
  });

  it('put out early, it is no longer alight', () => {
    const patch = new Hazard(Vec2.ZERO, PATCH, undefined, 1);
    patch.extinguish();
    expect(patch.alight).toBe(false);
  });
});
