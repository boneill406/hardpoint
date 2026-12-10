import type { EntityId, EntitySnapshot } from '../core/Entity';
import { Entity } from '../core/Entity';
import type { Vec2 } from '../core/Vec2';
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

export interface HazardSnapshot extends EntitySnapshot {
  readonly left: number;
}

/**
 * Something lying in the world that affects what enters it (walker spike,
 * ADR-0006): for now a patch of burning napalm from the flame projector. A
 * tank on it takes `perSecond` (once a tick, however many patches it is on) and
 * is set burning, credited to `owner`, including the owner's own tank. Fuel
 * landing on a patch keeps it alight (`refresh`) rather than stacking another.
 * No collision body: tanks drive through it. Mines and smoke will be hazards too.
 */
export class Hazard extends Entity {
  private left: number;

  constructor(
    position: Vec2,
    readonly patch: FirePatchDef,
    /** What a tank on it is set burning with (the weapon's `burn`). */
    readonly burn: BurnDef | undefined,
    /** Who laid it: credited with its damage and kills. */
    readonly owner: EntityId,
  ) {
    super({ position, heading: 0 });
    this.left = patch.seconds;
  }

  /** Seconds it has left to burn. */
  get secondsLeft(): number {
    return this.left;
  }

  /** 1 just laid or refreshed … 0 burnt out: how fierce it looks. */
  get strength(): number {
    return this.left / this.patch.seconds;
  }

  /** More fuel landed on it: it burns its full time again. */
  refresh(): void {
    this.left = this.patch.seconds;
  }

  /** Whether it still burns (false from the tick it burns out or is put out until it is removed). */
  get alight(): boolean {
    return this.left > 0;
  }

  /** Put out early (too many patches: the oldest goes); removed at the end of the tick. */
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

  override snapshot(): HazardSnapshot {
    return { ...super.snapshot(), left: this.left };
  }
}
