import { describe, expect, it } from 'vitest';
import { deployScale, SENTRY_DEPLOY } from '../../src/render/views/sentryMotion';
import { SENTRY_LAMP, SentryLamp } from '../../src/render/views/SentryLamp';

/** Seconds between each switch of the lamp, at 600 frames a second, as it runs out over `seconds`. */
function switchTimes(seconds: number): number[] {
  const lamp = new SentryLamp();
  const dt = 1 / 600;
  const times: number[] = [];
  let was = true;
  for (let t = 0; t < seconds; t += dt) {
    const fraction = SENTRY_LAMP.warnBelow * (1 - t / seconds);
    const lit = lamp.update(fraction, dt);
    if (lit !== was) {
      times.push(t);
    }
    was = lit;
  }
  return times;
}

describe('SentryLamp', () => {
  it('is lit steadily for most of its life', () => {
    const lamp = new SentryLamp();
    for (let frame = 0; frame < 100; frame++) {
      expect(lamp.update(0.5, 1 / 60)).toBe(true);
    }
  });

  it('blinks over the last quarter of its life', () => {
    expect(switchTimes(5).length).toBeGreaterThan(10);
  });

  it('blinks at steadily shortening intervals, never skipping', () => {
    const times = switchTimes(5);
    const gaps = times.slice(1).map((time, i) => time - (times[i] ?? 0));
    for (let i = 1; i < gaps.length; i++) {
      // Each half-blink is no longer than the one before (a frame of slack).
      expect(gaps[i] ?? 0).toBeLessThanOrEqual((gaps[i - 1] ?? 0) + 1 / 600 + 1e-9);
    }
    expect(gaps.at(-1) ?? 1).toBeLessThan((gaps[0] ?? 0) / 2);
  });

  it('blinks at the slow rate as the warning starts and the fast one at the end', () => {
    expect(SentryLamp.rate(SENTRY_LAMP.warnBelow)).toBeCloseTo(SENTRY_LAMP.slowHz, 9);
    expect(SentryLamp.rate(0)).toBeCloseTo(SENTRY_LAMP.fastHz, 9);
    expect(SentryLamp.rate(0.9)).toBe(0);
  });
});

describe('deployScale', () => {
  it('unfolds from its starting size to full size', () => {
    expect(deployScale(0)).toBeCloseTo(SENTRY_DEPLOY.from, 9);
    expect(deployScale(SENTRY_DEPLOY.seconds)).toBeCloseTo(1, 9);
    expect(deployScale(10)).toBeCloseTo(1, 9);
  });

  it('overshoots a little before settling, but never by much', () => {
    const peak = Math.max(
      ...Array.from({ length: 100 }, (_, i) => deployScale((i / 100) * SENTRY_DEPLOY.seconds)),
    );
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.1);
  });
});
