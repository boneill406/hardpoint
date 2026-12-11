import { describe, expect, it } from 'vitest';
import { PrimeLimiter } from '../../../../src/sim/combat/limiters/PrimeLimiter';
import { TICK_SECONDS } from '../../../../src/sim/core/time';

// Walker spike laser: hold to charge (test: 10 ticks), then it fires every tick while held.

/** Runs one tick per entry; returns the ticks that fired. */
function fire(
  held: readonly boolean[],
  limiter = new PrimeLimiter({ kind: 'prime', seconds: 10 / 60 }),
): number[] {
  const fired: number[] = [];
  held.forEach((trigger, tick) => {
    limiter.update(TICK_SECONDS, trigger);
    if (trigger && limiter.canFire()) {
      limiter.onFired();
      fired.push(tick);
    }
  });
  return fired;
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from }, (_, i) => from + i);

describe('PrimeLimiter', () => {
  it('charges for its time, then fires every tick while held', () => {
    expect(fire(Array<boolean>(20).fill(true))).toEqual(range(9, 20));
  });

  it('let go while charging: nothing, and the next pull charges from the start', () => {
    const held = [...Array<boolean>(8).fill(true), false, ...Array<boolean>(12).fill(true)];
    expect(fire(held)).toEqual(range(18, 21));
  });

  it('let go while firing: it stops, and the next pull charges again', () => {
    const held = [...Array<boolean>(15).fill(true), false, ...Array<boolean>(12).fill(true)];
    expect(fire(held)).toEqual([...range(9, 15), ...range(25, 28)]);
  });

  it('a tick it was allowed to fire but didn’t (another limiter said no) means charging again', () => {
    const limiter = new PrimeLimiter({ kind: 'prime', seconds: 10 / 60 });
    fire(Array<boolean>(12).fill(true), limiter);
    limiter.update(TICK_SECONDS, true); // live, but no shot this tick
    limiter.update(TICK_SECONDS, true);
    expect(limiter.canFire()).toBe(false);
    expect(limiter.describe()).toMatchObject({ kind: 'prime', phase: 'charging' });
  });
});
