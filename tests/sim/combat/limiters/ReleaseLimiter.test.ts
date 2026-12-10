import { describe, expect, it } from 'vitest';
import { ReleaseLimiter } from '../../../../src/sim/combat/limiters/ReleaseLimiter';
import type { ReleaseLimiterDef } from '../../../../src/sim/combat/WeaponDef';

const TICK = 1 / 60;

const DEF: ReleaseLimiterDef = {
  kind: 'release',
  chargeSeconds: 1.2,
  maxHold: 0,
  rechargeSeconds: 2,
  traverseWhileCharging: 0.5,
};

/** Runs `ticks` ticks with the trigger `held`, firing whenever the limiter allows (held, or on release); returns the ticks it fired on. */
function run(limiter: ReleaseLimiter, ticks: number, held: (tick: number) => boolean): number[] {
  const fired: number[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    const down = held(tick);
    limiter.update(TICK, down);
    if ((down && limiter.canFire()) || limiter.firesUnheld()) {
      limiter.onFired();
      fired.push(tick);
    }
  }
  return fired;
}

describe('ReleaseLimiter (railgun)', () => {
  it('held, it fires by itself the moment it is fully charged (1.2 s)', () => {
    const fired = run(new ReleaseLimiter(DEF), 80, () => true);
    expect(fired).toEqual([72]);
  });

  it('let go before it is charged, nothing fires and the charge is lost', () => {
    const limiter = new ReleaseLimiter(DEF);
    expect(run(limiter, 100, (tick) => tick < 60)).toEqual([]);
    expect(limiter.describe()).toEqual({ kind: 'release', phase: 'ready', progress: 1 });
  });

  it('after a shot it recharges for 2 s, and the next charge needs a fresh pull', () => {
    const limiter = new ReleaseLimiter(DEF);
    // Held throughout: one shot, then nothing however long it's held.
    expect(run(limiter, 400, () => true)).toEqual([72]);
    // Let go, pull again: charges from scratch.
    expect(run(limiter, 80, (tick) => tick > 0)).toEqual([73]);
  });

  it('a pull during the recharge does nothing until the recharge is done', () => {
    const limiter = new ReleaseLimiter(DEF);
    run(limiter, 73, () => true); // fires at 72
    // Released, then pulled again 1 s into the 2 s recharge and held.
    const fired = run(limiter, 300, (tick) => tick >= 60);
    // Ready 120 ticks after the shot (tick 119 here), charging from tick 120.
    expect(fired).toEqual([120 + 72]);
  });

  it('with a hold window, letting go inside it fires on release', () => {
    const limiter = new ReleaseLimiter({ ...DEF, maxHold: 0.5 });
    expect(run(limiter, 100, (tick) => tick < 80)).toEqual([80]);
  });

  it('with a hold window, holding past it fires by itself', () => {
    const limiter = new ReleaseLimiter({ ...DEF, maxHold: 0.5 });
    expect(run(limiter, 200, () => true)).toEqual([72 + 30]);
  });

  it('slows the turret while charging, not otherwise', () => {
    const limiter = new ReleaseLimiter(DEF);
    expect(limiter.traverseFactor()).toBe(1);
    limiter.update(TICK, true);
    limiter.update(TICK, true);
    expect(limiter.traverseFactor()).toBe(0.5);
    limiter.update(TICK, false);
    expect(limiter.traverseFactor()).toBe(1);
  });

  it('reports the charge and then the recharge as progress', () => {
    const limiter = new ReleaseLimiter(DEF);
    run(limiter, 37, () => true);
    const charging = limiter.describe();
    expect(charging.kind === 'release' && charging.phase).toBe('charging');
    expect(charging.kind === 'release' && charging.progress).toBeCloseTo(0.5, 9);
    run(limiter, 36 + 60, () => true); // fires, then 1 s of recharge
    const recharging = limiter.describe();
    expect(recharging.kind === 'release' && recharging.phase).toBe('recharging');
    expect(recharging.kind === 'release' && recharging.progress).toBeCloseTo(0.5, 1);
  });
});
