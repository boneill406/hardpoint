import type { Faction } from '../vehicles/Faction';

/** A blast's numbers (`WeaponDef.splash`). */
export interface SplashDef {
  readonly radius: number;
  readonly damage: number;
}

/** Slack for float drift in summed tick times. */
const TIME_EPSILON = 1e-9;

/** A mine's numbers (`WeaponDef.deploy.mine`); its blast is the weapon's `splash`. */
export interface MineDef {
  /** Seconds after it is laid before it can go off. */
  readonly armSeconds: number;
  /** An enemy tank's hull within this distance (u) sets it off once armed. */
  readonly triggerRadius: number;
}

/**
 * A mine (walker spike, weapons design §10 Deployables): what a mine `Hazard`
 * is. It arms `armSeconds` after it is laid; then any tank not of the layer's
 * faction coming within `triggerRadius` sets it off (Brendan: your own mines
 * never go off under you, though their blast still hurts you). A blast
 * reaching it sets it off too (`trip`), the tick after, so mines chain.
 */
export class Mine {
  private age = 0;
  private tripped = false;
  /** Seconds an EMP keeps it dead (walker spike, Brendan): it can't go off, and reads as unarmed. */
  private dead = 0;

  constructor(
    readonly def: MineDef,
    /** The layer's side: its tanks never set it off. */
    readonly faction: Faction,
    /** Its blast: the laying weapon's splash and name (kept, so a mine outlives its layer). */
    readonly blast: { readonly splash: SplashDef; readonly weapon: string },
  ) {}

  /** Armed: past its delay and not knocked out by an EMP. */
  get armed(): boolean {
    return this.age + TIME_EPSILON >= this.def.armSeconds && !this.isDisabled;
  }

  /** An EMP knocked it out for `seconds`: it can't go off meanwhile, and a blast won't trip it. */
  disable(seconds: number): void {
    this.dead = Math.max(this.dead, seconds);
    this.tripped = false;
  }

  get isDisabled(): boolean {
    return this.dead > TIME_EPSILON;
  }

  /** Seconds since it was laid. */
  get secondsLaid(): number {
    return this.age;
  }

  /** A blast reached it: it goes off on its next step. */
  trip(): void {
    if (!this.isDisabled) {
      this.tripped = true;
    }
  }

  /** Whether it was tripped by a blast and goes off now. */
  get isTripped(): boolean {
    return this.tripped;
  }

  step(dt: number): void {
    this.age += dt;
    this.dead = Math.max(0, this.dead - dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { age: this.age, tripped: this.tripped ? 1 : 0, dead: this.dead };
  }
}
