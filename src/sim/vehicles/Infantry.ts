import type { InfantryDef } from './InfantryDef';

/** Slack for float drift in summed tick times. */
const TIME_EPSILON = 1e-9;

/** What makes a `Vehicle` a soldier on foot (infantry plan): whether he is pinned, and for how long. */
export class Infantry {
  private pinLeft = 0;

  constructor(readonly def: InfantryDef) {}

  get pinned(): boolean {
    return this.pinLeft > TIME_EPSILON;
  }

  /** Face down for `seconds` from now, or longer if he already was. */
  pin(seconds: number): void {
    this.pinLeft = Math.max(this.pinLeft, seconds);
  }

  step(dt: number): void {
    this.pinLeft = Math.max(0, this.pinLeft - dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { pinLeft: this.pinLeft };
  }
}
