/** One reading of the frame rate: the average over a window and its slowest frame. */
export interface FrameReading {
  readonly fps: number;
  /** The longest single frame in the window (ms): stutters hide in averages. */
  readonly worstMs: number;
  /** Average time our own code took per frame (ms): sim, effects, sending draw calls. */
  readonly cpuMs: number;
  /** The part of `cpuMs` spent in the sim's ticks (ms); the rest is effects, overlays and rendering. */
  readonly simMs: number;
}

/**
 * Collects frame times and reports every `windowSeconds` (pure, tested). The
 * FPS counter shows the latest reading, so the number is steady enough to read.
 */
export class FrameStats {
  private elapsed = 0;
  private frames = 0;
  private worst = 0;
  private cpu = 0;
  private sim = 0;

  constructor(private readonly windowSeconds = 0.5) {}

  /**
   * Adds one frame (and how long our code took during it); returns a fresh
   * reading when a window completes, else undefined.
   */
  add(frameSeconds: number, cpuSeconds = 0, simSeconds = 0): FrameReading | undefined {
    if (!(frameSeconds > 0)) {
      return undefined;
    }
    this.elapsed += frameSeconds;
    this.frames++;
    this.worst = Math.max(this.worst, frameSeconds);
    this.cpu += Math.max(0, cpuSeconds);
    this.sim += Math.max(0, simSeconds);
    if (this.elapsed < this.windowSeconds) {
      return undefined;
    }
    const reading = {
      fps: this.frames / this.elapsed,
      worstMs: this.worst * 1000,
      cpuMs: (this.cpu / this.frames) * 1000,
      simMs: (this.sim / this.frames) * 1000,
    };
    this.elapsed = 0;
    this.frames = 0;
    this.worst = 0;
    this.cpu = 0;
    this.sim = 0;
    return reading;
  }
}
