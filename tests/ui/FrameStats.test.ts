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

  it('ignores zero or negative frame times', () => {
    expect(new FrameStats(0.01).add(0)).toBeUndefined();
  });
});
