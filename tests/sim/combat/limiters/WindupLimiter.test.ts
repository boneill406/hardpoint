import { describe, expect, it } from 'vitest';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import { SCOUT_MG } from '../../../../src/sim/defs/enemyWeapons';
import { WindupLimiter } from '../../../../src/sim/combat/limiters/WindupLimiter';

const TICK = 1 / 60;
const WINDUP = { kind: 'windup' as const, seconds: 0.3 };

/** Ticks of held trigger until it may fire (the first held tick is tick 0). */
function ticksUntilReady(limiter: WindupLimiter, held = (): boolean => true): number {
  for (let tick = 0; tick < 120; tick++) {
    limiter.update(TICK, held());
    if (limiter.canFire()) {
      return tick;
    }
  }
  return -1;
}

describe('WindupLimiter', () => {
  it('fires exactly 0.3 s (18 ticks) after the trigger is first held', () => {
    expect(ticksUntilReady(new WindupLimiter(WINDUP))).toBe(18);
  });

  it('releasing cancels: the next windup starts from zero', () => {
    const limiter = new WindupLimiter(WINDUP);
    for (let i = 0; i < 10; i++) limiter.update(TICK, true);
    limiter.update(TICK, false);
    expect(limiter.windingUp).toBe(false);
    expect(ticksUntilReady(limiter)).toBe(18);
  });

  it('each shot needs a fresh windup', () => {
    const limiter = new WindupLimiter(WINDUP);
    ticksUntilReady(limiter);
    limiter.onFired();
    expect(limiter.canFire()).toBe(false);
    expect(ticksUntilReady(limiter)).toBe(18);
  });

  it('reports progress for the telegraph', () => {
    const limiter = new WindupLimiter(WINDUP);
    for (let i = 0; i < 10; i++) limiter.update(TICK, true);
    const status = limiter.describe();
    expect(status.kind).toBe('windup');
    if (status.kind !== 'windup') return;
    expect(status.active).toBe(true);
    expect(status.progress).toBeCloseTo(9 / 18, 9);
  });
});

describe('WindupLimiter: one windup per burst (M7-2b3)', () => {
  it('a scout gun winds up once, fires its whole magazine, and winds up again after reloading', () => {
    const gun = new Weapon(SCOUT_MG);
    const fired: number[] = [];
    for (let tick = 0; tick < 60 * 5; tick++) {
      gun.update(TICK, true);
      if (gun.tryFire()) fired.push(tick);
    }
    const gaps = fired.slice(1).map((tick, i) => tick - (fired[i] ?? 0));
    const heat = SCOUT_MG.limiters.find((limiter) => limiter.kind === 'heat');
    const burst = heat?.kind === 'heat' ? heat.roundsToOverheat : 0;
    expect(burst).toBe(20); // playtest E15: 12 before
    expect(fired[0]).toBe(30); // 0.5 s of warning
    expect(Math.max(...gaps.slice(0, burst - 1))).toBeLessThanOrEqual(6); // then the burst without another
    expect(gaps[burst - 1]).toBeGreaterThanOrEqual(90 + 30); // cooling, then a fresh warning
  });

  it('letting go in mid-burst for longer than the gap needs a new warning', () => {
    const limiter = new WindupLimiter({ ...WINDUP, burstGap: 0.2 });
    ticksUntilReady(limiter);
    limiter.onFired();
    for (let i = 0; i < 13; i++) limiter.update(TICK, false);
    expect(limiter.canFire()).toBe(false);
    expect(ticksUntilReady(limiter)).toBe(18);
  });
});
