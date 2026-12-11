import type { EntityId, EntitySnapshot } from '../core/Entity';
import { Entity } from '../core/Entity';
import type { Vec2 } from '../core/Vec2';
import { FirePatch } from './FirePatch';
import { Mine } from './Mine';

/** What a hazard is: a napalm fire patch or a mine (smoke later). */
export type HazardEffect = FirePatch | Mine;

export interface HazardSnapshot extends EntitySnapshot {
  readonly effect: Readonly<Record<string, number>>;
}

/**
 * Something lying in the world that affects what enters it (walker spike,
 * ADR-0006): a burning napalm patch (`FirePatch`) or a mine (`Mine`); smoke
 * later. The effect is a component, so the entity stays one level below
 * `Entity` (rule 7). No collision body: tanks drive through it. Its damage
 * and kills are credited to `owner`, including the owner's own tank.
 */
export class Hazard extends Entity {
  constructor(
    position: Vec2,
    /** Who laid it. */
    readonly owner: EntityId,
    readonly effect: HazardEffect,
  ) {
    super({ position, heading: 0 });
  }

  /** The fire patch, if this is one. */
  get fire(): FirePatch | undefined {
    return this.effect instanceof FirePatch ? this.effect : undefined;
  }

  /** The mine, if this is one. */
  get mine(): Mine | undefined {
    return this.effect instanceof Mine ? this.effect : undefined;
  }

  override snapshot(): HazardSnapshot {
    return { ...super.snapshot(), effect: this.effect.snapshot() };
  }
}
