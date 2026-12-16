import { describe, expect, it } from 'vitest';
import { RunPerformance } from '../../src/app/RunPerformance';

/** `seconds` of steady frames at `fps`. */
function play(run: RunPerformance, fps: number, seconds: number, playing = true): void {
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    run.frame(1 / fps, playing);
  }
}

describe('RunPerformance', () => {
  it('keeps the lowest half-second fps and the longest frame of the run', () => {
    const run = new RunPerformance();
    play(run, 60, 3);
    play(run, 30, 2);
    run.frame(0.08, true);
    play(run, 60, 3);
    expect(run.summary()?.lowestFps).toBeLessThanOrEqual(30.001);
    expect(run.summary()?.lowestFps).toBeGreaterThan(20);
    expect(run.summary()?.worstMs).toBeCloseTo(80, 6);
  });

  it('ignores stalls while starting the run', () => {
    const run = new RunPerformance();
    run.frame(0.4, true);
    play(run, 60, 3);
    expect(run.summary()?.worstMs).toBeCloseTo(1000 / 60, 6);
    expect(run.summary()?.lowestFps).toBeCloseTo(60, 6);
  });

  it('ignores a pause and the stall on resuming', () => {
    const run = new RunPerformance();
    play(run, 60, 2.2); // ends part way through a window
    play(run, 5, 2, false);
    run.frame(0.3, true);
    play(run, 60, 3);
    expect(run.summary()?.worstMs).toBeCloseTo(1000 / 60, 6);
    expect(run.summary()?.lowestFps).toBeCloseTo(60, 6);
  });

  it('has nothing to report for a run too short to measure', () => {
    const run = new RunPerformance();
    play(run, 60, 0.5);
    expect(run.summary()).toBeUndefined();
  });
});
