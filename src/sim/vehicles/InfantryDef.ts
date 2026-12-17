/**
 * Makes a vehicle def a squad on foot (infantry plan): one entity drawn as
 * several soldiers. Everything else (walking, guns, spawning, damage) is the
 * vehicle's own.
 */
export interface InfantryDef {
  /**
   * Where each soldier stands when the squad faces forward (u from its
   * center). The health is shared out between them, and they fall from the end
   * of the list: the first is the last standing. Gun muzzles go by the same
   * order, so a fallen soldier's rifle falls silent.
   */
  readonly soldiers: readonly SoldierSpot[];
  /** Radius (u) one soldier takes up. */
  readonly soldierRadius: number;
  /** Seconds face down after an enemy vehicle drives over them: no moving, no firing. */
  readonly pinSeconds: number;
  /** How they get out from under a vehicle: a leap at `speed` u/s, slowing by `deceleration` u/s². */
  readonly dive: { readonly speed: number; readonly deceleration: number };
}

export interface SoldierSpot {
  readonly forward: number;
  readonly right: number;
}
