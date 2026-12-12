import { describe, expect, it } from 'vitest';
import {
  deployScale,
  SENTRY_DEPLOY,
  SENTRY_LAMP,
  sentryLamp,
} from '../../src/render/views/sentryMotion';

describe('sentryLamp', () => {
  it('is lit steadily for most of its life', () => {
    for (const age of [0, 0.13, 0.4, 2.7]) {
      expect(sentryLamp(0.5, age)).toBe(1);
    }
  });

  it('blinks over the last quarter of its life', () => {
    const fraction = SENTRY_LAMP.warnBelow * 0.99;
    const samples = Array.from({ length: 40 }, (_, i) => sentryLamp(fraction, i * 0.05));
    expect(samples).toContain(0);
    expect(samples).toContain(1);
  });

  it('blinks faster as it runs out', () => {
    const changes = (fraction: number): number => {
      let count = 0;
      for (let i = 1; i < 600; i++) {
        if (sentryLamp(fraction, i / 600) !== sentryLamp(fraction, (i - 1) / 600)) {
          count++;
        }
      }
      return count;
    };
    expect(changes(0.01)).toBeGreaterThan(changes(SENTRY_LAMP.warnBelow * 0.9));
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
