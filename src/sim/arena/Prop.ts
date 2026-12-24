import { Entity } from '../core/Entity';
import type { EntityId } from '../core/Entity';
import type { Transform } from '../core/Transform';
import type { Vec2 } from '../core/Vec2';
import type { Health } from '../combat/Health';
import type { Faction } from '../vehicles/Faction';
import type { VehicleDef } from '../vehicles/VehicleDef';

/** Destructible concrete (concrete plan): a low barrier, or one block of a wall. */
export type ConcreteKind = 'concreteBarrier' | 'concreteWall';

export type PropKind = 'pillar' | 'crate' | 'barricade' | 'door' | 'wreck' | ConcreteKind;

/** Whether `kind` is concrete: worn by hits, but only those harder than it (`CONCRETE.hardness`). */
export function isConcrete(kind: PropKind): kind is ConcreteKind {
  return kind === 'concreteBarrier' || kind === 'concreteWall';
}

/** What a wreck (wrecks plan W1) was: the render draws it as that vehicle, burnt. */
export interface WreckOf {
  /** The destroyed vehicle's id, gone from the world once the wreck stands. */
  readonly vehicle: EntityId;
  readonly def: VehicleDef;
  readonly faction: Faction;
  /** Where its turret pointed when it died (radians, world heading). */
  readonly turret: number;
  /** The hit that destroyed it: how hard its death is drawn (wrecks plan W3). */
  readonly death: WreckDeath;
  /**
   * How fast it was going when it died (u/s along its heading; negative in
   * reverse): a track thrown on the move is laid out behind it, one thrown
   * standing still stays by its wheels (Brendan, W3).
   */
  readonly speed: number;
}

/** The killing hit, as the render needs it to pick how hard the vehicle died (`deathDegree`). */
export interface WreckDeath {
  /** Damage the hit would have dealt with health to spare: the last MG round of many is still small. */
  readonly force: number;
  /** A weapon that explodes (a blast's splash, a rocket or shell with splash, a mine). */
  readonly blast: boolean;
  /** Where it struck (for a blast, the hull point nearest it). */
  readonly point: Vec2;
}

/** What a placed prop (walker spike: a barricade) carries beyond arena cover. */
export interface PropExtras {
  /** Worn down by every direct hit; at 0 the prop is removed. Arena cover has none. */
  readonly health?: Health;
  /** The tank that placed it. */
  readonly owner?: EntityId;
  /** Set for a wreck: the vehicle it was. */
  readonly wreck?: WreckOf;
}

/**
 * Static cover: pillars and crates (architecture.md §3, M2 plan D5). An entity,
 * unlike walls, so a crate can be destroyed in M3 through the normal
 * `World.remove` → `EntityDestroyed` path and the renderer drops its view.
 * A door (room-clearing mode) stands in its doorway while shut and is removed to open it.
 * A barricade (walker spike) is cover a tank places, with `health`.
 * A wreck (wrecks plan W1) is what a destroyed tank or Humvee leaves: cover
 * with `health`, worn down like a barricade. Concrete (concrete plan) is
 * arena cover with `health`: a barrier, or a block of a wall.
 */
export class Prop extends Entity {
  readonly health: Health | undefined;
  readonly owner: EntityId | undefined;
  readonly wreck: WreckOf | undefined;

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
    this.wreck = extras.wreck;
  }
}
