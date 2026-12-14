import { describe, expect, it } from 'vitest';
import {
  HIT_FLASH_SECONDS,
  HIT_MARKER_SIZE,
  advanceFlash,
  flashStrength,
  markerSize,
  startFlash,
} from '../../src/ui/hitMarker';

describe('hit feedback (P13)', () => {
  it('a hit shows for 0.2 s, a kill for 0.4 s', () => {
    const hit = startFlash(undefined, 'weapon', false);
    expect(advanceFlash(hit, HIT_FLASH_SECONDS.hit - 0.01)).toBeDefined();
    expect(advanceFlash(hit, HIT_FLASH_SECONDS.hit)).toBeUndefined();
    const kill = startFlash(undefined, 'weapon', true);
    expect(advanceFlash(kill, 0.3)).toBeDefined();
    expect(advanceFlash(kill, HIT_FLASH_SECONDS.kill)).toBeUndefined();
  });

  it('holds full strength for its first half, then fades', () => {
    const hit = startFlash(undefined, 'weapon', false);
    expect(flashStrength({ ...hit, age: 0.09 })).toBe(1);
    expect(flashStrength({ ...hit, age: 0.15 })).toBeCloseTo(0.5, 9);
  });

  it('a plain hit never cuts a kill short; a new hit restarts a hit (flames stay lit)', () => {
    const kill = { ...startFlash(undefined, 'weapon', true), age: 0.1 };
    expect(startFlash(kill, 'weapon', false)).toBe(kill);
    const hit = { ...startFlash(undefined, 'weapon', false), age: 0.15 };
    expect(startFlash(hit, 'weapon', false).age).toBe(0);
    expect(startFlash(hit, 'deployable', true)).toEqual({
      source: 'deployable',
      kill: true,
      age: 0,
    });
  });

  it('a kill’s marker is larger, pops then settles, and always fits inside the reticle', () => {
    const kill = startFlash(undefined, 'weapon', true);
    const settled = markerSize({ ...kill, age: 0.2 }, 100);
    expect(settled.outer).toBe(HIT_MARKER_SIZE.kill.outer);
    expect(markerSize(kill, 100).outer).toBeGreaterThan(settled.outer);
    expect(markerSize(startFlash(undefined, 'weapon', false), 100).outer).toBeLessThan(
      settled.outer,
    );
    expect(markerSize(kill, 6).outer).toBeLessThanOrEqual(6);
  });
});
