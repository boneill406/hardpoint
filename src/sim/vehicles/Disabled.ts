/** Slack for float drift in summed tick times. */
const TIME_EPSILON = 1e-9;

/**
 * A tank whose electronics an EMP knocked out (walker spike, Brendan): while
 * active it can't fire (every trigger counts as released, so windups and
 * charges cancel), its turret holds still, and it drives at `speedFactor` of
 * its throttle and turn (Brendan: it slows them too). A second EMP refreshes
 * the time left; it never stacks.
 */
export class Disabled {
  private left = 0;
  private factor = 1;

  /** An EMP caught the tank: disabled for `seconds` from now (or longer, if it already was). */
  apply(seconds: number, speedFactor = 1): void {
    this.left = Math.max(this.left, seconds);
    this.factor = Math.min(this.active ? this.factor : 1, speedFactor);
  }

  /** × its throttle and turn while disabled; 1 otherwise. */
  get speedFactor(): number {
    return this.active ? this.factor : 1;
  }

  get active(): boolean {
    return this.left > TIME_EPSILON;
  }

  get secondsLeft(): number {
    return this.left;
  }

  step(dt: number): void {
    this.left = Math.max(0, this.left - dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { left: this.left };
  }
}
