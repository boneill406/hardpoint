import { FrameStats } from '../ui/FrameStats';

/** The run's worst moments, for the summary's "Performance" table. */
export interface PerformanceSummary {
  /** The lowest half-second average, as the FPS counter would have shown it. */
  readonly lowestFps: number;
  /** The longest single frame (ms). */
  readonly worstMs: number;
}

/**
 * Remembers how badly one run ever ran (Brendan, P23), so a playtester needn't
 * watch the FPS counter while fighting. Same readings as the counter. Frames
 * outside play don't count, nor the first second after starting or resuming:
 * loading and returning to the window stall the browser, not the game.
 */
export class RunPerformance {
  private readings = new FrameStats();
  private playedFor = 0;
  private worst: PerformanceSummary | undefined;

  constructor(private readonly settleSeconds = 1) {}

  /** Once per frame with real elapsed seconds; `playing` is false in menus. */
  frame(seconds: number, playing: boolean): void {
    if (!playing) {
      this.playedFor = 0;
      this.readings = new FrameStats(); // a half-filled window must not span a pause
      return;
    }
    if (this.playedFor < this.settleSeconds) {
      this.playedFor += seconds;
      return;
    }
    const reading = this.readings.add(seconds);
    if (reading !== undefined) {
      this.worst = {
        lowestFps: Math.min(this.worst?.lowestFps ?? Infinity, reading.fps),
        worstMs: Math.max(this.worst?.worstMs ?? 0, reading.worstMs),
      };
    }
  }

  /** Undefined when the run was too short to measure. */
  summary(): PerformanceSummary | undefined {
    return this.worst;
  }
}
