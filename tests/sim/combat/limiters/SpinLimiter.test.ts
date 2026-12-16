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
  it('fires at once from a standstill, then speeds up as it spins', () => {
    const limiter = new SpinLimiter(SPIN);
    const firstSecond = shots(limiter, 60); // rate climbing from 6 to 20: ~13 on average
    expect(firstSecond).toBeGreaterThanOrEqual(11);
    expect(firstSecond).toBeLessThanOrEqual(14);
    expect(shots(limiter, 60)).toBe(20); // full spin: 20 rounds/s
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
      // The first shot is the barrel already at the top at rest.
      expect(fired).toBe(1 + Math.floor(spinOf(limiter).turned + 1e-9));
    }
  });

  it('spin is the barrel speed and the fire rate, as a fraction of full', () => {
    const limiter = new SpinLimiter(SPIN);
    for (let tick = 0; tick < 70; tick++) {
      limiter.update(DT, true);
      const { spin, turned, previousTurned } = spinOf(limiter);
      expect((turned - previousTurned) / DT).toBeCloseTo(spin * SPIN.maxRate, 6);
      expect(spin).toBeGreaterThanOrEqual(SPIN.minRate / SPIN.maxRate);
    }
    expect(spinOf(limiter).spin).toBe(1);
  });

  it('coasts down steadily after release and stops with a barrel at the top, ready to fire', () => {
    for (const heldTicks of [1, 7, 23, 60, 85]) {
      const limiter = new SpinLimiter(SPIN);
      shots(limiter, heldTicks);
      let ticks = 0;
      let last = spinOf(limiter).spin;
      while (spinOf(limiter).spin > 0) {
        limiter.update(DT, false);
        expect(spinOf(limiter).spin).toBeLessThan(last);
        expect(limiter.canFire()).toBe(spinOf(limiter).spin === 0);
        last = spinOf(limiter).spin;
        ticks++;
      }
      expect(ticks * DT).toBeLessThan(0.65);
      const { turned, previousTurned } = spinOf(limiter);
      expect(Number.isInteger(turned)).toBe(true);
      expect(turned).toBeGreaterThanOrEqual(previousTurned);
      expect(turned - previousTurned).toBeLessThan(0.05); // no jump into place
      expect(shots(limiter, 1)).toBe(1);
    }
  });

  it('a quick re-press starts from the spin that is left', () => {
    const limiter = new SpinLimiter(SPIN);
    shots(limiter, 70);
    shots(limiter, 10, false);
    const left = spinOf(limiter).spin;
    expect(left).toBeGreaterThan(0.6);
    limiter.update(DT, true);
    expect(spinOf(limiter).spin).toBeGreaterThan(left);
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
    shots(limiter, 60);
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
      if (tick === 90) expect(gun.spread()).toBeCloseTo(degToRad(3), 6);
      if (!gun.canFire() && gun.describe().some((s) => s.kind === 'heat' && s.overheated)) break;
    }
    expect(fired).toBe(70);
  });
});
