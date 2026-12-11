import type { BurnDef } from '../vehicles/Burning';

/** A fire patch's numbers (`WeaponDef.napalm.patch`). */
export interface FirePatchDef {
  /** u. */
  readonly radius: number;
  /** Seconds it burns after the last fuel landed on it. */
  readonly seconds: number;
  /** Damage per second to a tank on it (before the armor multiplier). */
  readonly perSecond: number;
}

/**
 * A patch of burning napalm from the flame projector (walker spike): what a
 * fire `Hazard` is. A tank on it takes `perSecond` (once a tick, however many
 * patches it is on) and is set burning. Fuel landing on it keeps it alight
 * (`refresh`) rather than stacking another.
 */
export class FirePatch {
  private left: number;

  constructor(
    readonly def: FirePatchDef,
    /** What a tank on it is set burning with (the weapon's `burn`). */
    readonly burn: BurnDef | undefined,
  ) {
    this.left = def.seconds;
  }

  /** Seconds it has left to burn. */
  get secondsLeft(): number {
    return this.left;
  }

  /** 1 just laid or refreshed … 0 burnt out: how fierce it looks. */
  get strength(): number {
    return this.left / this.def.seconds;
  }

  /** More fuel landed on it: it burns its full time again. */
  refresh(): void {
    this.left = this.def.seconds;
  }

  /** Whether it still burns (false from the tick it burns out or is put out until it is removed). */
  get alight(): boolean {
    return this.left > 0;
  }

  /** Put out early (too many patches: the oldest goes). */
  extinguish(): void {
    this.left = 0;
  }

  /** Advances one tick; true once it has burnt out. */
  step(dt: number): boolean {
    this.left = Math.max(0, this.left - dt);
    if (this.left <= 1e-9) {
      this.left = 0;
    }
    return !this.alight;
  }

  snapshot(): Readonly<Record<string, number>> {
    return { left: this.left };
  }
}
