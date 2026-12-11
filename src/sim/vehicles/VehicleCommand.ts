import type { Vec2 } from '../core/Vec2';
import type { WeaponSlot } from './VehicleDef';

/** Identifies a human player (1 in the slice; more with co-op). */
export type PlayerId = number;

/**
 * What a controller wants a vehicle to do this tick. Player input and AI both
 * produce this same shape, so `Vehicle` doesn't know who is driving it
 * (architecture.md §4, `Controller`).
 */
export interface VehicleCommand {
  /** -1 (full reverse) to 1 (full forward). */
  readonly throttle: number;
  /** -1 to 1; positive turns toward +x (clockwise seen from above), like heading. */
  readonly turn: number;
  /**
   * Ground-plane point the turret should face, or undefined to hold its current
   * heading (no aim input: an idle player, a released stick, the cursor off the ground).
   */
  readonly aimPoint: Vec2 | undefined;
  readonly firePrimary: boolean;
  readonly fireSecondary: boolean;
  /** The third trigger (walker spike: deployables). Left out: not held, so AI and old scripts need no change. */
  readonly fireUtility?: boolean;
  /**
   * Twin-stick movement for legged vehicles (walker spike): the world direction
   * to walk, length 0..1 = how hard. Tracked vehicles ignore it and use
   * `throttle` / `turn`; legged ones ignore those and use this.
   */
  readonly move?: Vec2;
}

/** Whether `command` holds the trigger for `slot`. */
export function triggerHeld(command: VehicleCommand, slot: WeaponSlot): boolean {
  switch (slot) {
    case 'primary':
      return command.firePrimary;
    case 'secondary':
      return command.fireSecondary;
    case 'utility':
      return command.fireUtility === true;
  }
}

/** No input: stand still, hold fire. A vehicle starts with this, and a player with no input gets it. */
export const IDLE_COMMAND: VehicleCommand = {
  throttle: 0,
  turn: 0,
  aimPoint: undefined,
  firePrimary: false,
  fireSecondary: false,
};
