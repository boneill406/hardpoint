import { describe, expect, it } from 'vitest';
import {
  BARRICADE_RAISE,
  barricadeWear,
  panelRaise,
  raiseSeconds,
} from '../../src/render/views/barricadeMotion';

describe('barricade raise', () => {
  it('each panel starts flat and ends upright, one after another', () => {
    expect(panelRaise(0, 0)).toBe(0);
    expect(panelRaise(BARRICADE_RAISE.staggerSeconds * 0.9, 1)).toBe(0);
    expect(panelRaise(raiseSeconds(3), 2)).toBe(1);
    expect(panelRaise(0.1, 0)).toBeGreaterThan(panelRaise(0.1, 1));
  });

  it('overshoots a little past upright before it settles', () => {
    let peak = 0;
    for (let age = 0; age <= BARRICADE_RAISE.swingSeconds; age += 0.005) {
      peak = Math.max(peak, panelRaise(age, 0));
    }
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1 + BARRICADE_RAISE.overshoot);
  });

  it('all three panels are up within half a second', () => {
    expect(raiseSeconds(3)).toBeLessThan(0.5);
  });
});

describe('barricade wear', () => {
  it('is 0 at full health, 1 at none, clamped outside', () => {
    expect(barricadeWear(1)).toBe(0);
    expect(barricadeWear(0)).toBe(1);
    expect(barricadeWear(0.25)).toBeCloseTo(0.75);
    expect(barricadeWear(2)).toBe(0);
  });
});
