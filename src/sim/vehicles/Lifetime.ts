/**
 * How long a vehicle has left before it shuts down (walker spike: a deployed
 * sentry, `VehicleDef.lifetime`). Without a limit it never runs out. Ticked
 * by the simulation, which removes the vehicle when it does.
 */
export class Lifetime {
  private left: number;

  constructor(private readonly seconds: number | undefined) {
    this.left = seconds ?? Number.POSITIVE_INFINITY;
  }

  /** Seconds left; infinite without a limit. */
  get secondsLeft(): number {
    return this.left;
  }

  /** 1 when new, falling to 0 as it runs out; always 1 without a limit. */
  get fraction(): number {
    return this.seconds === undefined ? 1 : Math.max(0, this.left / this.seconds);
  }

  /** Ages it by `dt`; true on the tick it runs out. */
  step(dt: number): boolean {
    if (this.seconds === undefined || this.left <= 0) {
      return false;
    }
    // A hair of slack so a whole number of ticks lands exactly on zero despite float sums.
    this.left = Math.max(0, this.left - dt);
    return this.left <= 1e-9;
  }

  snapshot(): Readonly<Record<string, number>> {
    return this.seconds === undefined ? {} : { left: this.left };
  }
}
