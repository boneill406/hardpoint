import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { Lifetime } from '../../../src/sim/vehicles/Lifetime';

describe('Lifetime', () => {
  it('runs out on exactly the last tick of its seconds, once', () => {
    const lifetime = new Lifetime(1);
    const outs: number[] = [];
    for (let tick = 0; tick < 120; tick++) {
      if (lifetime.step(TICK_SECONDS)) {
        outs.push(tick);
      }
    }
    expect(outs).toEqual([59]);
    expect(lifetime.fraction).toBe(0);
  });

  it('without a limit never runs out and stays full', () => {
    const lifetime = new Lifetime(undefined);
    for (let tick = 0; tick < 600; tick++) {
      expect(lifetime.step(TICK_SECONDS)).toBe(false);
    }
    expect(lifetime.fraction).toBe(1);
    expect(lifetime.snapshot()).toEqual({});
  });

  it('falls from 1 to 0 as it runs down', () => {
    const lifetime = new Lifetime(2);
    for (let tick = 0; tick < 60; tick++) {
      lifetime.step(TICK_SECONDS);
    }
    expect(lifetime.fraction).toBeCloseTo(0.5, 9);
  });
});
