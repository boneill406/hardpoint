import { describe, expect, it } from 'vitest';
import { FirePatch } from '../../../src/sim/hazards/FirePatch';

const PATCH = { radius: 0.9, seconds: 4, perSecond: 12 };

describe('FirePatch', () => {
  it('burns down and reports when it is out', () => {
    const patch = new FirePatch(PATCH, undefined);
    expect(patch.step(3.9)).toBe(false);
    expect(patch.strength).toBeCloseTo(0.1 / 4, 6);
    expect(patch.step(0.1)).toBe(true);
    expect(patch.alight).toBe(false);
  });

  it('fresh fuel gives it its full time again', () => {
    const patch = new FirePatch(PATCH, undefined);
    patch.step(3);
    patch.refresh();
    expect(patch.secondsLeft).toBe(4);
    expect(patch.strength).toBe(1);
  });

  it('put out early, it is no longer alight', () => {
    const patch = new FirePatch(PATCH, undefined);
    patch.extinguish();
    expect(patch.alight).toBe(false);
  });
});
