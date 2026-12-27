import type { EntityId } from '../core/Entity';
import type { Transform } from '../core/Transform';
import type { Vec2 } from '../core/Vec2';
import type { Faction } from './Faction';
import type { VehicleDef } from './VehicleDef';

/**
 * A vehicle as controllers see it (M4 plan D1): readable, with nothing that
 * changes state. `Vehicle` satisfies it, so this costs no copying; the type
 * system stops a controller calling `applyCommand`, `drive` or `health.damage`
 * on another tank, or on its own (CLAUDE.md rule 3).
 */
export interface VehicleView {
  readonly id: EntityId;
  readonly def: VehicleDef;
  readonly faction: Faction;
  readonly transform: Transform;
  readonly linearVelocity: Vec2;
  readonly angularVelocity: number;
  readonly health: { readonly current: number; readonly max: number; readonly depleted: boolean };
  readonly turret: { readonly heading: number };
  /** The main gun's reload: 0 just fired … 1 ready. Crews know when they can shoot again. */
  readonly mainGunReload: number;
  /** The same for what it throws or deploys (the utility trigger): 1 also with nothing there. A sergeant knows when his next grenade is ready (P3). */
  readonly utilityReload: number;
  /** The main gun can't fire for a while: its magazine is being changed, or it has overheated. */
  readonly gunSpent: boolean;
  /** How far its flamethrower reaches (u); 0 without one. You can see it carries one. */
  readonly flameRange: number;
  /** A soldier face down after a near miss or a tank: he can't move or fire. Always false for vehicles. */
  readonly pinned: boolean;
  /** A player drives it (its controller is a `PlayerController`): who allies rally on between fights. */
  readonly piloted: boolean;
  /** Where the turret pivots now: where sight and aim are measured from. */
  turretPivot(): Vec2;
}
