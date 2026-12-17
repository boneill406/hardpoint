import type { InfantryDef } from './InfantryDef';

/** Slack for float drift in summed tick times. */
const TIME_EPSILON = 1e-9;

/** What makes a `Vehicle` a soldier on foot (infantry plan): whether he is pinned, and for how long. */
export class Infantry {
  private pinLeft = 0;
  /** Whether he jumps clear of the vehicle now coming at him; undefined while none is. */
  private nerve: boolean | undefined;

  constructor(readonly def: InfantryDef) {}

  get pinned(): boolean {
    return this.pinLeft > TIME_EPSILON;
  }

  /** Face down for `seconds` from now, or longer if he already was. */
  pin(seconds: number): void {
    this.pinLeft = Math.max(this.pinLeft, seconds);
  }

  /**
   * Whether he jumps from a vehicle that is upon him. Decided once per charge
   * (`roll`), or he would surely jump sooner or later as it came on.
   */
  jumps(roll: () => boolean): boolean {
    this.nerve ??= roll();
    return this.nerve;
  }

  /** Nothing is coming at him (any more). */
  settle(): void {
    this.nerve = undefined;
  }

  step(dt: number): void {
    this.pinLeft = Math.max(0, this.pinLeft - dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { pinLeft: this.pinLeft, nerve: this.nerve === undefined ? -1 : Number(this.nerve) };
  }
}
