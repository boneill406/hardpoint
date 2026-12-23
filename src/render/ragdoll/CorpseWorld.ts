import type { Entity } from '../../sim/core/Entity';
import type { Arena } from '../../sim/arena/Arena';
import type { DeathCause } from '../views/infantry/deaths';
import type { RagdollPose, RagdollStart } from './Ragdoll';

/** One corpse, however its physics runs (spikes: Rapier 3D or Jolt). */
export interface Corpse {
  /** At rest (or gone): nothing about him changes until he is woken. */
  readonly asleep: boolean;
  /** How he is drawn `alpha` of the way from the last step to the next. */
  drawn(alpha: number): RagdollPose;
}

/** The physics the dead fall in, whichever engine runs it (`?ragdoll=on|pure|jolt`). */
export interface CorpseWorld {
  /** The dead go limp at the hit, with no hand-made fall first. */
  readonly pure: boolean;
  /** Which deaths fall into it; the rest keep their hand-made falls. */
  readonly causes: readonly DeathCause[];
  /** How far (0 … 1) from the last step to the next to draw them this frame. */
  readonly alpha: number;
  /** How many corpses are moving. */
  readonly awake: number;
  add(start: RagdollStart): Corpse;
  remove(corpse: Corpse): void;
  syncProps(entities: readonly Entity[]): void;
  step(seconds: number): void;
  clear(): void;
  setArena(arena: Arena): void;
}
