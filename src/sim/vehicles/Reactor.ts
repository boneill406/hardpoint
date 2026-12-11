/** A chassis's reactor (`VehicleDef.reactor`; weapons design §3). */
export interface ReactorDef {
  /** Energy when full. */
  readonly capacity: number;
  /** Energy per second it refills, once nothing has drawn for `refillDelay` s. */
  readonly refillPerSecond: number;
  readonly refillDelay: number;
  /** Fraction of `capacity` it must refill to after running dry before anything can draw again. */
  readonly rearmAt: number;
}

const EPSILON = 1e-9;

/**
 * The one energy pool every energy weapon on a vehicle draws from (walker
 * spike, weapons design §3): two energy weapons compete for the same power.
 * It refills on its own once nothing has drawn for a moment; run it dry and
 * it locks until it is back to `rearmAt`, like an overheated MG. The chassis
 * never slows (pillar 1). Advanced once per tick by the vehicle, before its
 * weapons fire.
 */
export class Reactor {
  private stored: number;
  private sinceDraw = Number.POSITIVE_INFINITY;
  private isLocked = false;

  constructor(readonly def: ReactorDef) {
    this.stored = def.capacity;
  }

  /** 0 empty … 1 full. */
  get fraction(): number {
    return this.stored / this.def.capacity;
  }

  get energy(): number {
    return this.stored;
  }

  /** Ran dry and not yet back to `rearmAt`: nothing can draw. */
  get locked(): boolean {
    return this.isLocked;
  }

  /** Whether a weapon may draw now. */
  get canDraw(): boolean {
    return !this.isLocked && this.stored > EPSILON;
  }

  update(dt: number): void {
    this.sinceDraw += dt;
    if (this.sinceDraw + EPSILON >= this.def.refillDelay) {
      this.stored = Math.min(this.def.capacity, this.stored + this.def.refillPerSecond * dt);
    }
    if (this.isLocked && this.fraction + EPSILON >= this.def.rearmAt) {
      this.isLocked = false;
    }
  }

  /** A weapon fired: takes `amount` (never below empty); empty locks it. */
  draw(amount: number): void {
    this.stored = Math.max(0, this.stored - amount);
    this.sinceDraw = 0;
    if (this.stored <= EPSILON) {
      this.stored = 0;
      this.isLocked = true;
    }
  }

  snapshot(): Readonly<Record<string, number>> {
    return {
      energy: this.stored,
      sinceDraw: Number.isFinite(this.sinceDraw) ? this.sinceDraw : -1,
      locked: this.isLocked ? 1 : 0,
    };
  }
}
