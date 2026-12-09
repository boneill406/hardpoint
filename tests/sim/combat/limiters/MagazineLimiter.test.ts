import { describe, expect, it } from 'vitest';
import { MagazineLimiter } from '../../../../src/sim/combat/limiters/MagazineLimiter';

const DT = 1 / 60;
const MAGAZINE = { kind: 'magazine' as const, rounds: 3, interval: 10 / 60, reloadSeconds: 1 };

/** Ticks (0-based) on which the limiter allowed a shot, holding or not as `held` says. */
function firingTicks(
  limiter: MagazineLimiter,
  ticks: number,
  held: (tick: number) => boolean = () => true,
) {
  const fired: number[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    limiter.update(DT);
    if (held(tick) && limiter.canFire()) {
      limiter.onFired();
      fired.push(tick);
    }
  }
  return fired;
}

describe('MagazineLimiter', () => {
  it('held, it fires the magazine one interval apart, then reloads in full and fires again', () => {
    // 3 rounds 10 ticks apart; the reload starts at the last (tick 20) and takes 60 ticks.
    expect(firingTicks(new MagazineLimiter(MAGAZINE), 101)).toEqual([0, 10, 20, 80, 90, 100]);
  });

  it('stopping part way keeps the rounds left: no reload until the magazine is empty', () => {
    const limiter = new MagazineLimiter(MAGAZINE);
    // Two rounds, then a long pause: the third is still there, the magazine isn't topped up.
    const fired = firingTicks(limiter, 200, (tick) => tick < 15 || tick >= 150);
    expect(fired).toEqual([0, 10, 150]);
    expect(limiter.describe()).toMatchObject({ loaded: 0, reloading: true });
  });

  it('reports rounds left and reload progress for the HUD', () => {
    const limiter = new MagazineLimiter(MAGAZINE);
    expect(limiter.describe()).toEqual({
      kind: 'magazine',
      loaded: 3,
      rounds: 3,
      reload: 1,
      reloading: false,
    });
    firingTicks(limiter, 21); // all three gone at tick 20
    firingTicks(limiter, 30, () => false); // half the 1 s reload
    const status = limiter.describe();
    expect(status.kind === 'magazine' && status.reload).toBeCloseTo(0.5, 9);
  });
});
