import { describe, expect, it } from 'vitest';
import { BurnGlow } from '../../src/render/views/BurnGlow';

const FRAME = 1 / 60;

describe('BurnGlow', () => {
  it('stays dark on a vehicle that is not burning', () => {
    expect(new BurnGlow().update(false, FRAME)).toBe(0);
  });

  it('eases in, flickers but never goes out while it burns, then fades to nothing', () => {
    const glow = new BurnGlow();
    expect(glow.update(true, FRAME)).toBeLessThan(0.2);
    for (let i = 0; i < 30; i++) glow.update(true, FRAME);
    const burning = Array.from({ length: 120 }, () => glow.update(true, FRAME));
    expect(Math.min(...burning)).toBeGreaterThanOrEqual(0.7);
    expect(Math.max(...burning)).toBeLessThanOrEqual(1);
    expect(Math.max(...burning) - Math.min(...burning)).toBeGreaterThan(0.1);
    for (let i = 0; i < 30; i++) glow.update(false, FRAME);
    expect(glow.update(false, FRAME)).toBe(0);
  });
});
