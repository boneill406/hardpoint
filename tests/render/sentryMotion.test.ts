import { describe, expect, it } from 'vitest';
import {
  LEG_LENGTH,
  SENTRY_LEGS,
  sentryPose,
  STANDING_ANGLE,
} from '../../src/render/views/sentryMotion';
import { SENTRY_LAMP, SentryLamp } from '../../src/render/views/SentryLamp';

/** Seconds of each switch of the lamp, at 600 frames a second, as it runs out over `seconds`. */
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

describe('sentryPose', () => {
  it('drops folded, lamp dark', () => {
    const start = sentryPose(0);
    expect(start.legAngle).toBe(SENTRY_LEGS.foldedAngle);
    expect(start.hingeHeight).toBeCloseTo(SENTRY_LEGS.restHeight + SENTRY_LEGS.dropHeight, 9);
    expect(start.lampOn).toBe(false);
  });

  it('stands exactly as built when set up: feet on the floor, turret up, lamp lit', () => {
    const done = sentryPose(1);
    expect(done.legAngle).toBeCloseTo(STANDING_ANGLE, 9);
    expect(done.hingeHeight).toBeCloseTo(SENTRY_LEGS.standHeight, 9);
    expect(done.turretOffset).toBeCloseTo(0, 9);
    expect(done.lampOn).toBe(true);
    // The feet reach the floor at the standing angle.
    expect(done.hingeHeight - LEG_LENGTH * Math.cos(done.legAngle)).toBeCloseTo(
      SENTRY_LEGS.footHeight,
      9,
    );
  });

  it('never sinks below its resting height and only rises once landed', () => {
    let previous = sentryPose(0.2).hingeHeight;
    for (let i = 21; i <= 100; i++) {
      const pose = sentryPose(i / 100);
      expect(pose.hingeHeight).toBeGreaterThanOrEqual(SENTRY_LEGS.restHeight - 1e-9);
      expect(pose.hingeHeight).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = pose.hingeHeight;
    }
  });
});
