import type { Entity, EntityId } from './Entity';
import type { EventBus } from './EventBus';
import type { SimEvents } from './SimEvents';

/** Any entity class, including abstract ones such as `Entity` itself. */
type EntityClass<T extends Entity> = abstract new (...args: never[]) => T;

/**
 * The set of live entities. Iteration is always in insertion order, never hash
 * or object order, so the same inputs visit entities in the same order (M1-7).
 *
 * Removal is deferred to the end of the tick: a tank destroyed by the first
 * shell of a tick is still there for the rest of it, so systems never iterate
 * over a list that shrinks under them, and every system sees the same world.
 */
export class World {
  private readonly entities = new Map<EntityId, Entity>();
  private readonly pendingRemovals = new Set<EntityId>();
  private nextId: EntityId = 1;
  /**
   * `ofType`'s answers, kept until an entity comes or goes: asked many times
   * a tick by every controller, over hundreds of props (2026-12-28 profile).
   */
  private readonly byType = new Map<EntityClass<Entity>, Entity[]>();

  constructor(private readonly events: EventBus<SimEvents>) {}

  /** Adds an entity immediately, gives it the next id and queues `EntitySpawned`. */
  add<T extends Entity>(entity: T): T {
    const id = this.nextId++;
    entity.assignId(id);
    this.entities.set(id, entity);
    this.byType.clear();
    this.events.emit('EntitySpawned', { id });
    return entity;
  }

  /** Marks an entity for removal at the end of the tick. Unknown or already-marked ids are ignored. */
  remove(id: EntityId): void {
    if (this.entities.has(id)) {
      this.pendingRemovals.add(id);
    }
  }

  /** Whether `id` is marked for removal at the end of this tick. */
  isRemoving(id: EntityId): boolean {
    return this.pendingRemovals.has(id);
  }

  get(id: EntityId): Entity | undefined {
    return this.entities.get(id);
  }

  /** Every entity, in insertion order. A copy, so adding during iteration is safe. */
  all(): Entity[] {
    return [...this.entities.values()];
  }

  /** Entities that are instances of `type` (subclasses included), in insertion order. */
  ofType<T extends Entity>(type: EntityClass<T>): T[] {
    let matches = this.byType.get(type) as T[] | undefined;
    if (matches === undefined) {
      matches = [];
      for (const entity of this.entities.values()) {
        if (entity instanceof type) {
          matches.push(entity);
        }
      }
      this.byType.set(type, matches);
    }
    // A copy, as before: callers sort and filter what they get.
    return matches.slice();
  }

  /** Called by `Simulation` at the end of each tick. Queues `EntityDestroyed` in removal order. */
  applyRemovals(): void {
    for (const id of this.pendingRemovals) {
      this.entities.delete(id);
      this.byType.clear();
      this.events.emit('EntityDestroyed', { id });
    }
    this.pendingRemovals.clear();
  }
}
