import { describe, expect, it } from 'vitest';
import { SemiLimiter } from '../../../../src/sim/combat/limiters/SemiLimiter';

describe('SemiLimiter', () => {
  it('one shot per pull: holding never fires a second, releasing re-arms', () => {
    const limiter = new SemiLimiter();
    limiter.update(1 / 60, true);
    expect(limiter.canFire()).toBe(true);
    limiter.onFired();
    for (let i = 0; i < 120; i++) limiter.update(1 / 60, true);
    expect(limiter.canFire()).toBe(false);
    limiter.update(1 / 60, false);
    expect(limiter.canFire()).toBe(true);
  });
});
