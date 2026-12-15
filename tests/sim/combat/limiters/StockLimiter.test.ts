import { describe, expect, it } from 'vitest';
import { StockLimiter } from '../../../../src/sim/combat/limiters/StockLimiter';
import { TICK_SECONDS } from '../../../../src/sim/core/time';

const STOCK = { kind: 'stock', charges: 3, rechargeSeconds: 6 } as const;
const RECHARGE_TICKS = 360;

function advance(limiter: StockLimiter, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    limiter.update(TICK_SECONDS);
  }
}

describe('StockLimiter', () => {
  it('starts full and fires until its charges run out', () => {
    const stock = new StockLimiter(STOCK);
    for (let i = 0; i < 3; i++) {
      expect(stock.canFire()).toBe(true);
      stock.onFired();
    }
    expect(stock.canFire()).toBe(false);
  });

  it('charges come back one at a time, every 6 s, starting from the first used', () => {
    const stock = new StockLimiter(STOCK);
    stock.onFired();
    stock.onFired();
    advance(stock, RECHARGE_TICKS - 1);
    expect(stock.describe()).toMatchObject({ kind: 'stock', count: 1 });
    advance(stock, 1);
    expect(stock.describe()).toMatchObject({ kind: 'stock', count: 2 });
    advance(stock, RECHARGE_TICKS);
    expect(stock.describe()).toMatchObject({ kind: 'stock', count: 3 });
  });

  it('describes fixed places: shots empty from the left, the first spent comes back in place', () => {
    const stock = new StockLimiter(STOCK);
    stock.onFired();
    stock.onFired();
    advance(stock, RECHARGE_TICKS / 2);
    const status = stock.describe();
    if (status.kind !== 'stock') throw new Error('not a stock');
    const [coming, waiting, full] = status.rounds;
    expect(coming).toBeCloseTo(0.5, 6);
    expect(waiting).toBe(0);
    expect(full).toBe(1);
  });

  it('a place never moves while charges are spent and come back (P18)', () => {
    const stock = new StockLimiter(STOCK);
    const rounds = (): readonly number[] => {
      const status = stock.describe();
      if (status.kind !== 'stock') throw new Error('not a stock');
      return status.rounds;
    };
    stock.onFired();
    advance(stock, RECHARGE_TICKS / 3);
    stock.onFired();
    stock.onFired();
    // The first spent (left) keeps refilling where it is; the others wait empty.
    expect(rounds()[0]).toBeCloseTo(1 / 3, 6);
    expect(rounds().slice(1)).toEqual([0, 0]);
    advance(stock, (RECHARGE_TICKS * 2) / 3);
    expect(rounds()[0]).toBe(1);
    expect(rounds()[1]).toBeCloseTo(0, 6);
    expect(rounds()[2]).toBe(0);
    advance(stock, RECHARGE_TICKS / 2);
    expect(rounds()[1]).toBeCloseTo(0.5, 6);
    // A shot now takes the leftmost loaded place; the middle one keeps coming back.
    stock.onFired();
    expect(rounds()[0]).toBe(0);
    expect(rounds()[1]).toBeCloseTo(0.5, 6);
    expect(rounds()[2]).toBe(0);
  });
});
