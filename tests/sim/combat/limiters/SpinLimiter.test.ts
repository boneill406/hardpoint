import { describe, expect, it } from 'vitest';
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

describe('SpinLimiter', () => {
  it('fires at once from a standstill, then speeds up as it spins', () => {
    const limiter = new SpinLimiter(SPIN);
    const firstSecond = shots(limiter, 60); // rate climbing from 6 to 20: ~13 on average
    expect(firstSecond).toBeGreaterThanOrEqual(11);
    expect(firstSecond).toBeLessThanOrEqual(14);
    expect(shots(limiter, 60)).toBe(20); // full spin: 20 rounds/s
  });

  it('spins down over 0.5 s after release, so a quick re-press starts fast', () => {
    const limiter = new SpinLimiter(SPIN);
    shots(limiter, 60);
    shots(limiter, 15, false); // a quarter second off: half spin left
    const status = limiter.describe();
    expect(status.kind === 'spin' ? status.spin : -1).toBeCloseTo(0.5, 6);
    shots(limiter, 30, false);
    expect(limiter.describe()).toEqual({ kind: 'spin', spin: 0 });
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
      if (tick === 60) expect(gun.spread()).toBeCloseTo(degToRad(3), 6);
      if (!gun.canFire() && gun.describe().some((s) => s.kind === 'heat' && s.overheated)) break;
    }
    expect(fired).toBe(70);
  });
});
