import { describe, expect, it } from 'vitest';
import { MINE_LOOK, mineBlinkRate } from '../../src/render/views/mineBlink';

describe('mineBlinkRate', () => {
  it('blinks slowly with no threat near, and fast at the trigger radius', () => {
    expect(mineBlinkRate(Number.POSITIVE_INFINITY, 1.2)).toBe(MINE_LOOK.slowRate);
    expect(mineBlinkRate(MINE_LOOK.farDistance, 1.2)).toBe(MINE_LOOK.slowRate);
    expect(mineBlinkRate(1.5, 1.2)).toBe(MINE_LOOK.fastRate);
  });

  it('speeds up steadily as a tank closes in', () => {
    const rates = [9, 7, 5, 3].map((distance) => mineBlinkRate(distance, 1.2));
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i]).toBeGreaterThan(rates[i - 1] ?? 0);
    }
  });
});
