import { Entity } from '../core/Entity';
import type { EntityId } from '../core/Entity';
import type { Transform } from '../core/Transform';
import type { Health } from '../combat/Health';

export type PropKind = 'pillar' | 'crate' | 'barricade' | 'door';

/** What a placed prop (walker spike: a barricade) carries beyond arena cover. */
export interface PropExtras {
  /** Worn down by every direct hit; at 0 the prop is removed. Arena cover has none. */
  readonly health?: Health;
  /** The tank that placed it. */
  readonly owner?: EntityId;
}

/**
 * Static cover: pillars and crates (architecture.md §3, M2 plan D5). An entity,
 * unlike walls, so a crate can be destroyed in M3 through the normal
 * `World.remove` → `EntityDestroyed` path and the renderer drops its view.
 * A door (room-clearing mode) stands in its doorway while shut and is removed to open it.
 * A barricade (walker spike) is cover a tank places, with `health`.
 */
export class Prop extends Entity {
  readonly health: Health | undefined;
  readonly owner: EntityId | undefined;

  constructor(
    transform: Transform,
    readonly kind: PropKind,
    /** Footprint along the prop's own x (width) and z (depth); also its collision box from M2-3. */
    readonly size: { readonly width: number; readonly depth: number },
    readonly destructible: boolean,
    extras: PropExtras = {},
  ) {
    super(transform);
    this.health = extras.health;
    this.owner = extras.owner;
  }
}
