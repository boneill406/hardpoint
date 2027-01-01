import { describe, expect, it } from 'vitest';
import { groundRange } from '../../../src/render/camera/groundRange';
import { LOOK_RIGS } from '../../../src/render/camera/lookPose';

describe('groundRange', () => {
  const { chase } = LOOK_RIGS;

  it('is where the camera looks at the middle of the screen', () => {
    expect(groundRange(chase, 0)).toBeCloseTo(chase.ahead + chase.height / Math.tan(chase.pitch));
  });

  it('grows up the screen and has no end at the horizon', () => {
    expect(groundRange(chase, 0.3)).toBeGreaterThan(groundRange(chase, 0));
    expect(groundRange(chase, -0.5)).toBeLessThan(groundRange(chase, 0));
    expect(groundRange(chase, 0.9)).toBe(Infinity);
  });
});
