import { describe, expect, it } from 'vitest';
import { FrameStats } from '../../src/ui/FrameStats';

describe('FrameStats', () => {
  it('reports once per window: average fps and the slowest frame', () => {
    const stats = new FrameStats(0.5);
    let reading;
    for (let i = 0; i < 29; i++) {
      expect(stats.add(1 / 60)).toBeUndefined();
    }
    reading = stats.add(1 / 20); // one 50 ms hitch completes the window
    expect(reading?.worstMs).toBeCloseTo(50, 9);
    expect(reading?.fps).toBeCloseTo(30 / (29 / 60 + 1 / 20), 9);
    reading = stats.add(1 / 60);
    expect(reading).toBeUndefined();
  });

  it('averages our own per-frame CPU time over the window', () => {
    const stats = new FrameStats(0.09);
    let reading;
    for (let i = 0; i < 6; i++) reading = stats.add(1 / 60, i % 2 === 0 ? 0.004 : 0.008, 0.002);
    expect(reading?.cpuMs).toBeCloseTo(6, 9);
    expect(reading?.simMs).toBeCloseTo(2, 9);
  });

  it('ignores zero or negative frame times', () => {
    expect(new FrameStats(0.01).add(0)).toBeUndefined();
  });
});
