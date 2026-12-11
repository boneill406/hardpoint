import { describe, expect, it } from 'vitest';
import { Disabled } from '../../../src/sim/vehicles/Disabled';

describe('Disabled (EMP)', () => {
  it('lasts its seconds, then ends', () => {
    const disabled = new Disabled();
    expect(disabled.active).toBe(false);
    disabled.apply(2.5);
    disabled.step(2.4);
    expect(disabled.active).toBe(true);
    disabled.step(0.1);
    expect(disabled.active).toBe(false);
  });

  it('a second EMP refreshes the time left; it never stacks', () => {
    const disabled = new Disabled();
    disabled.apply(2.5);
    disabled.step(1);
    disabled.apply(2.5);
    expect(disabled.secondsLeft).toBeCloseTo(2.5, 9);
  });
});
