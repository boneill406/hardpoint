/** Tuning for the pad's aim range (`PAD_RANGE` in bindings.ts). */
export interface PadRangeDef {
  readonly start: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/**
 * How far out the pad aims when the aim assist has no target (P6, Brendan):
 * D-pad up and down step it, one step per press, kept across the run. Lobbed
 * weapons land there; for direct fire it only places the crosshair. Pure,
 * unit-tested.
 */
export class PadRange {
  private current: number;
  private upHeld = false;
  private downHeld = false;

  constructor(private readonly def: PadRangeDef) {
    this.current = def.start;
  }

  get value(): number {
    return this.current;
  }

  /** This frame's D-pad: steps once on each press (not while held). Returns whether it changed. */
  update(up: boolean, down: boolean): boolean {
    const before = this.current;
    if (up && !this.upHeld) {
      this.current = Math.min(this.def.max, this.current + this.def.step);
    }
    if (down && !this.downHeld) {
      this.current = Math.max(this.def.min, this.current - this.def.step);
    }
    this.upHeld = up;
    this.downHeld = down;
    return this.current !== before;
  }
}
