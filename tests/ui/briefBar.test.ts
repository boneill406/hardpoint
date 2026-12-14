import { describe, expect, it } from 'vitest';
import { BRIEF_BAR, briefBarAlpha } from '../../src/ui/briefBar';

describe('briefBarAlpha', () => {
  it('shows fully just after a hit, then fades out by about 2 s', () => {
    expect(briefBarAlpha(0)).toBe(1);
    expect(briefBarAlpha(BRIEF_BAR.hold)).toBe(1);
    expect(briefBarAlpha(BRIEF_BAR.hold + BRIEF_BAR.fade / 2)).toBeCloseTo(0.5, 9);
    expect(briefBarAlpha(BRIEF_BAR.hold + BRIEF_BAR.fade)).toBeCloseTo(0, 9);
    expect(briefBarAlpha(10)).toBe(0);
    expect(BRIEF_BAR.hold + BRIEF_BAR.fade).toBeCloseTo(2, 9);
  });
});
