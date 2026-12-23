import type { EventBus } from '../core/EventBus';
import type { SimEvents } from '../core/SimEvents';
import type { World } from '../core/World';
import { Prop } from './Prop';

/**
 * Takes a wreck away (wrecks plan W1): too many standing, in a gate's way, or
 * on a respawn spot. `WreckBurntOut`, then `EntityDestroyed` at the end of the tick.
 */
export function burnOutWreck(world: World, events: EventBus<SimEvents>, wreck: Prop): void {
  if (world.isRemoving(wreck.id)) {
    return;
  }
  events.emit('WreckBurntOut', { wreck: wreck.id, point: wreck.transform.position });
  world.remove(wreck.id);
}

/** Wrecks still standing (not being removed this tick), oldest first. */
export function standingWrecks(world: World): Prop[] {
  return world
    .ofType(Prop)
    .filter((prop) => prop.kind === 'wreck' && !world.isRemoving(prop.id))
    .sort((a, b) => a.id - b.id);
}
