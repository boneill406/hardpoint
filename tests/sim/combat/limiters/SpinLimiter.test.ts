import { describe, expect, it } from 'vitest';
import type { SpinStatus } from '../../../../src/sim/combat/limiters/FireLimiter';
import { SpinLimiter } from '../../../../src/sim/combat/limiters/SpinLimiter';
import { Weapon } from '../../../../src/sim/combat/Weapon';
import { degToRad } from '../../../../src/sim/core/angles';
import { CHAIN_GUN } from '../../../../src/sim/defs/weapons';

const DT = 1 / 60;
const SPIN = {
  kind: 'spin' as const,
  minRate: 6,
  maxRate: 20,
  startSeconds: 0.25,
  spinUpSeconds: 1,
  spinDownSeconds: 0.5,
  minSpreadFraction: 0.5,
  traverseAtFullSpin: 0.5,
};

/** Shots fired over `ticks` with the trigger as `held` says. */
function shots(limiter: SpinLimiter, ticks: number, held = true): number {
  let fired = 0;
  for (let tick = 0; tick < ticks; tick++) {
    limiter.update(DT, held);
    if (held && limiter.canFire()) {
      limiter.onFired();
      fired++;
    }
  }
  return fired;
}

function spinOf(limiter: SpinLimiter): SpinStatus {
  const status = limiter.describe();
  if (status.kind !== 'spin') {
    throw new Error('expected a spin status');
  }
  return status;
}

describe('SpinLimiter', () => {
  it('spins up to its starting rate before the first round, then speeds up', () => {
    const limiter = new SpinLimiter(SPIN);
    expect(shots(limiter, 14)).toBe(0); // still under 6 rounds/s
    expect(spinOf(limiter).spin).toBeLessThan(0.3);
    expect(shots(limiter, 6)).toBe(1); // by a third of a second
    const nextSecond = shots(limiter, 60); // climbing from 6 to 20: ~13 on average
    expect(nextSecond).toBeGreaterThanOrEqual(12);
    expect(nextSecond).toBeLessThanOrEqual(15);
    expect(shots(limiter, 60)).toBe(20); // full spin: 20 rounds/s
  });

  it('a short tap from rest fires nothing', () => {
    const limiter = new SpinLimiter(SPIN);
    expect(shots(limiter, 8)).toBe(0);
    expect(shots(limiter, 60, false)).toBe(0);
    expect(spinOf(limiter).spin).toBe(0);
  });

  it('fires exactly once for each barrel that comes to the top, at any speed', () => {
    const limiter = new SpinLimiter(SPIN);
    let fired = 0;
    for (let tick = 0; tick < 150; tick++) {
      limiter.update(DT, true);
      if (limiter.canFire()) {
        limiter.onFired();
        fired++;
      }
      expect(fired).toBe(Math.floor(spinOf(limiter).turned + 1e-9));
    }
  });

  it('spin is the barrel speed and the fire rate, as a fraction of full', () => {
    const limiter = new SpinLimiter(SPIN);
    for (let tick = 0; tick < 90; tick++) {
      limiter.update(DT, true);
      const { spin, turned, previousTurned } = spinOf(limiter);
      expect((turned - previousTurned) / DT).toBeCloseTo(spin * SPIN.maxRate, 6);
    }
    expect(spinOf(limiter).spin).toBe(1);
  });

  it('runs down over 0.5 s after release, and a quick re-press fires within a barrel or two', () => {
    const limiter = new SpinLimiter(SPIN);
    shots(limiter, 90);
    expect(shots(limiter, 15, false)).toBe(0);
    expect(spinOf(limiter).spin).toBeCloseTo(0.5, 6);
    expect(shots(limiter, 7)).toBeGreaterThanOrEqual(1);
    shots(limiter, 40, false);
    expect(spinOf(limiter).spin).toBe(0);
  });

  it('tapping never beats holding', () => {
    const held = shots(new SpinLimiter(SPIN), 120);
    const limiter = new SpinLimiter(SPIN);
    let tapped = 0;
    for (let tick = 0; tick < 120; tick++) {
      tapped += shots(limiter, 1, tick % 2 === 0);
    }
    expect(tapped).toBeLessThan(held);
  });

  it('widens the spread and slows the turret as it spins up', () => {
    const limiter = new SpinLimiter(SPIN);
    expect(limiter.spreadScale()).toBe(0.5);
    expect(limiter.traverseFactor()).toBe(1);
    shots(limiter, 76);
    expect(limiter.spreadScale()).toBeCloseTo(1, 6);
    expect(limiter.traverseFactor()).toBeCloseTo(0.5, 6);
  });

  it('the chain gun: 1.5° spread at rest, 3° at full spin, and overheats after ~70 rounds', () => {
    const gun = new Weapon(CHAIN_GUN);
    expect(gun.spread()).toBeCloseTo(degToRad(1.5), 9);
    let fired = 0;
    for (let tick = 0; tick < 600; tick++) {
      gun.update(DT, true);
      if (gun.tryFire()) fired++;
      if (tick === 106) expect(gun.spread()).toBeCloseTo(degToRad(3), 6);
      if (!gun.canFire() && gun.describe().some((s) => s.kind === 'heat' && s.overheated)) break;
    }
    expect(fired).toBe(70);
  });
});
