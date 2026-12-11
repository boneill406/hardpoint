import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { Mine } from '../../../src/sim/hazards/Mine';

const MINE = { armSeconds: 1, triggerRadius: 1.2 };
const BLAST = { splash: { radius: 2, damage: 40 }, weapon: 'Mine layer' };

describe('Mine', () => {
  it('arms after 1 s, not before', () => {
    const mine = new Mine(MINE, 'player', BLAST);
    for (let i = 0; i < 59; i++) mine.step(TICK_SECONDS);
    expect(mine.armed).toBe(false);
    mine.step(TICK_SECONDS);
    expect(mine.armed).toBe(true);
  });

  it('a blast trips it, armed or not', () => {
    const mine = new Mine(MINE, 'player', BLAST);
    expect(mine.isTripped).toBe(false);
    mine.trip();
    expect(mine.isTripped).toBe(true);
  });
});
