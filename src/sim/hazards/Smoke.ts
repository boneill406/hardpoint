/** A smoke screen's numbers (`WeaponDef.smoke`). */
export interface SmokeDef {
  /** u, at full thickness. */
  readonly radius: number;
  /** Seconds it lasts in all. */
  readonly seconds: number;
  /** Over its last this many seconds it thins: its radius shrinks to nothing. */
  readonly thinSeconds: number;
  /** Its centre is this far (u) ahead of the turret pivot, along the turret. */
  readonly ahead: number;
}

/**
 * A smoke screen (walker spike; weapons design §10 Deployables): what a smoke
 * `Hazard` is. It blocks sight only: nobody sees or aims through it
 * (`WorldQueries.lineOfSight`), while shots pass. Full size at once, then it
 * thins over its last `thinSeconds`, so sight lines open up as it fades.
 */
export class Smoke {
  private left: number;

  constructor(readonly def: SmokeDef) {
    this.left = def.seconds;
  }

  /** Seconds it has left. */
  get secondsLeft(): number {
    return this.left;
  }

  /** 1 while thick … 0 gone: how much of it is left, for its size and look. */
  get strength(): number {
    const { thinSeconds } = this.def;
    return thinSeconds <= 0 ? (this.left > 0 ? 1 : 0) : Math.min(1, this.left / thinSeconds);
  }

  /** How far (u) from its centre it blocks sight now. */
  get radius(): number {
    return this.def.radius * this.strength;
  }

  /** Advances one tick; true once it has cleared. */
  step(dt: number): boolean {
    this.left = Math.max(0, this.left - dt);
    if (this.left <= 1e-9) {
      this.left = 0;
    }
    return this.left === 0;
  }

  snapshot(): Readonly<Record<string, number>> {
    return { left: this.left };
  }
}
