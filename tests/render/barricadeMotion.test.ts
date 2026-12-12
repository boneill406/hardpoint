import { describe, expect, it } from 'vitest';
import {
  BARRICADE_RAISE,
  BARRICADE_WEAR,
  panelRaise,
  raiseSeconds,
  wearStage,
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
  it('goes in three clear steps: fresh above 2/3 health, battered above 1/3, wrecked below', () => {
    expect(wearStage(1)).toBe(0);
    expect(wearStage(0.67)).toBe(0);
    expect(wearStage(0.6)).toBe(1);
    expect(wearStage(0.34)).toBe(1);
    expect(wearStage(0.3)).toBe(2);
    expect(wearStage(0)).toBe(2);
  });

  it('each stage looks worse than the last: darker, more askew, smokier', () => {
    expect(BARRICADE_WEAR).toHaveLength(3);
    for (let stage = 1; stage < BARRICADE_WEAR.length; stage++) {
      const now = BARRICADE_WEAR[stage];
      const before = BARRICADE_WEAR[stage - 1];
      expect(now?.tint).toBeGreaterThan(before?.tint ?? 1);
      expect(now?.smokePerSecond).toBeGreaterThan(before?.smokePerSecond ?? 1);
      expect(Math.max(...(now?.lean ?? []))).toBeGreaterThan(Math.max(...(before?.lean ?? [])));
    }
  });
});
