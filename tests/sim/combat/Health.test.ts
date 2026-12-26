import { describe, expect, it } from 'vitest';
import { Health } from '../../../src/sim/combat/Health';

describe('Health', () => {
  it('starts full and loses what it is dealt', () => {
    const health = new Health(60);
    expect(health.current).toBe(60);
    expect(health.damage(32.5)).toBe(32.5);
    expect(health.current).toBe(27.5);
    expect(health.depleted).toBe(false);
  });

  it('never goes below zero, and reports only what was actually lost', () => {
    const health = new Health(60);
    health.damage(50);
    expect(health.damage(62.5)).toBe(10);
    expect(health.current).toBe(0);
    expect(health.depleted).toBe(true);
  });

  it('an invincible one (lowest 1) takes every hit down to 1 and is never destroyed', () => {
    const health = new Health(100, 1);
    expect(health.damage(30)).toBe(30);
    expect(health.damage(500)).toBe(69);
    expect(health.current).toBe(1);
    expect(health.depleted).toBe(false);
    expect(health.damage(50)).toBe(0);
    expect(health.repair(40)).toBe(40);
  });

  it('ignores negative damage (no healing through hits)', () => {
    const health = new Health(60);
    expect(health.damage(-5)).toBe(0);
    expect(health.current).toBe(60);
  });

  it('repairs up to max and reports only what was actually added (M5-3)', () => {
    const health = new Health(100);
    health.damage(50);
    expect(health.repair(20)).toBe(20);
    expect(health.current).toBe(70);
    expect(health.repair(50)).toBe(30);
    expect(health.current).toBe(100);
    expect(health.repair(20)).toBe(0);
    expect(health.repair(-5)).toBe(0);
  });

  it('cannot repair a destroyed vehicle', () => {
    const health = new Health(60);
    health.damage(60);
    expect(health.repair(20)).toBe(0);
    expect(health.depleted).toBe(true);
  });

  it('its floor can be raised mid-run and lowered again (the playtest panel)', () => {
    const health = new Health(60);
    health.floor = 1;
    expect(health.damage(100)).toBe(59);
    expect(health.depleted).toBe(false);
    health.floor = 0;
    expect(health.damage(100)).toBe(1);
    expect(health.depleted).toBe(true);
  });

  it('rejects a non-positive max', () => {
    expect(() => new Health(0)).toThrow(RangeError);
  });
});
