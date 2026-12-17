import { describe, expect, it } from 'vitest';
import {
  DAMAGE_LOOK,
  damageEffects,
  damageVent,
  steadyPuffs,
} from '../../src/render/views/tank/damageLook';
import { PLAYER_TANK } from '../../src/sim/defs/vehicles';

describe('damageEffects', () => {
  it('a healthy tank shows nothing; below half it smokes; below a quarter it also sparks and smolders', () => {
    expect(damageEffects(1)).toEqual({
      smokePerSecond: 0,
      heavySmoke: false,
      sparksPerSecond: 0,
      smolderPerSecond: 0,
    });
    expect(damageEffects(0.5).smokePerSecond).toBe(0);
    const hurt = damageEffects(0.4);
    expect(hurt.smokePerSecond).toBeGreaterThan(0);
    expect(hurt.sparksPerSecond).toBe(0);
    const wrecked = damageEffects(0.2);
    expect(wrecked.sparksPerSecond).toBeGreaterThan(0);
    expect(wrecked.smolderPerSecond).toBeGreaterThan(0);
  });

  it('the smoke is light while damaged and turns heavy below a quarter', () => {
    expect(damageEffects(0.4).heavySmoke).toBe(false);
    expect(damageEffects(0.25).heavySmoke).toBe(false);
    expect(damageEffects(0.24).heavySmoke).toBe(true);
  });

  it('builds as health falls: starts visibly at each threshold, strongest at no health', () => {
    expect(damageEffects(0.4999).smokePerSecond).toBeCloseTo(DAMAGE_LOOK.smoke.from, 2);
    expect(damageEffects(0).smokePerSecond).toBe(DAMAGE_LOOK.smoke.to);
    let last = damageEffects(0.5);
    for (let health = 0.49; health >= 0; health -= 0.01) {
      const now = damageEffects(health);
      expect(now.smokePerSecond).toBeGreaterThanOrEqual(last.smokePerSecond);
      expect(now.smolderPerSecond).toBeGreaterThanOrEqual(last.smolderPerSecond);
      last = now;
    }
  });
});

describe('steadyPuffs', () => {
  it('spaces puffs evenly: 16 per second at 64 fps is one every fourth frame', () => {
    let carry = 0;
    const frames: number[] = [];
    for (let frame = 0; frame < 64; frame++) {
      const due = steadyPuffs(carry, 16, 1 / 64);
      carry = due.carry;
      if (due.count > 0) {
        frames.push(frame);
      }
    }
    expect(frames).toHaveLength(16);
    const gaps = frames.slice(1).map((frame, i) => frame - (frames[i] ?? 0));
    expect(new Set(gaps)).toEqual(new Set([4]));
  });

  it('a long frame owes several puffs at once', () => {
    expect(steadyPuffs(0.5, 10, 0.25)).toEqual({ count: 3, carry: expect.closeTo(0, 9) as number });
  });
});

describe('damageVent', () => {
  it('is the two intakes on the player’s tank, clear of the plain hatch between them (P67)', () => {
    const { apart = 0, across } = damageVent(PLAYER_TANK.look);
    expect(apart - across).toBeGreaterThan(0.17); // half the hatch's width
  });

  it('is the hood on the Humvee, whose engine is in front, and the rear deck on tanks', () => {
    expect(damageVent('scout').forward).toBeGreaterThan(0);
    for (const look of ['light', 'medium', 'heavy', undefined] as const) {
      expect(damageVent(look).forward).toBeLessThan(0);
    }
  });
});
