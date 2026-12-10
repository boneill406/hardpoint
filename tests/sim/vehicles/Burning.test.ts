import { describe, expect, it } from 'vitest';
import { Burning } from '../../../src/sim/vehicles/Burning';

const TICK = 1 / 60;
const BURN = { seconds: 1.5, perSecond: 8 };

/** Total burn damage over `ticks` ticks (one `step` each). */
function burnFor(burning: Burning, ticks: number): number {
  let total = 0;
  for (let i = 0; i < ticks; i++) {
    total += burning.step(TICK)?.amount ?? 0;
  }
  return total;
}

describe('Burning', () => {
  it('a tank never set alight takes nothing', () => {
    const burning = new Burning();
    expect(burnFor(burning, 60)).toBe(0);
    expect(burning.active).toBe(false);
  });

  it('after the flame leaves, it burns 1.5 s at 8/s (12 in all), credited to who lit it', () => {
    const burning = new Burning();
    burning.ignite(BURN, 7);
    expect(burning.step(TICK)).toBeUndefined(); // the tick it was lit: only the flame's damage
    expect(burning.step(TICK)).toEqual({ amount: 8 * TICK, attacker: 7 });
    expect(burnFor(burning, 200)).toBeCloseTo(12 - 8 * TICK, 9);
    expect(burning.active).toBe(false);
  });

  it('while still in the flame it takes no afterburn, and each flame refreshes it rather than stacking', () => {
    const burning = new Burning();
    let inFlame = 0;
    for (let i = 0; i < 120; i++) {
      burning.ignite(BURN, 7);
      inFlame += burning.step(TICK)?.amount ?? 0;
    }
    expect(inFlame).toBe(0);
    expect(burnFor(burning, 200)).toBeCloseTo(12, 9);
  });
});
