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

  it('describes fixed places: full first, then the one coming back, then empty', () => {
    const stock = new StockLimiter(STOCK);
    stock.onFired();
    stock.onFired();
    advance(stock, RECHARGE_TICKS / 2);
    const status = stock.describe();
    if (status.kind !== 'stock') throw new Error('not a stock');
    const [full, coming, empty] = status.rounds;
    expect(full).toBe(1);
    expect(coming).toBeCloseTo(0.5, 6);
    expect(empty).toBe(0);
  });
});
