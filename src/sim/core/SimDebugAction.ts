import type { WeaponDef } from '../combat/WeaponDef';
import type { EntityId } from './Entity';

/**
 * A debug change to the game, passed to `Simulation.tick` with the tick's
 * commands so it still happens inside a tick (CLAUDE.md rule 3) and would
 * replay with them. Walker spike: the weapon picker's refit.
 */
export type SimDebugAction = {
  readonly kind: 'refit';
  readonly vehicle: EntityId;
  readonly hardpoint: string;
  readonly weapon: WeaponDef;
};
