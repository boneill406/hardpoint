import type { StealthDef } from '../ai/Exposure';
import type { NavGrid } from '../ai/NavGrid';
import type { WeaponSlot } from '../vehicles/VehicleDef';
import type { VehicleView } from '../vehicles/VehicleView';
import type { EntityId } from './Entity';
import type { Vec2 } from './Vec2';

/** Who is looking and at what, for `lineOfSight`. */
export interface SightLine {
  /** The looker: its own hull and barrels never block its view. */
  readonly viewer?: EntityId;
  /** The thing looked at: reaching it counts as clear, even if the ray touches it first. */
  readonly target?: EntityId;
  /** See through smoke (walls and tanks still block): is smoke all that's in the way? */
  readonly throughSmoke?: boolean;
}

/** A patch of burning ground. */
export interface Fire {
  readonly center: Vec2;
  readonly radius: number;
}

/** Keeping out of sight on the way somewhere. */
export interface Stealth {
  readonly watcher: Vec2;
  readonly def: StealthDef;
}

/**
 * What a controller may ask about the world (M4 plan D1): read-only queries
 * answered by the simulation inside the tick, so answers are deterministic and
 * nothing a controller does can change state. AI tests can pass a small fake.
 */
export interface SimQueries {
  /** Every live vehicle, in world order. */
  vehicles(): readonly VehicleView[];
  vehicle(id: EntityId): VehicleView | undefined;
  /**
   * True if nothing solid lies between `from` and `to` (walls, cover, other
   * tanks), testing a thin circle swept along the line (M4 plan D5), and no
   * smoke screen crosses it (walker spike), unless `throughSmoke`.
   */
  lineOfSight(from: Vec2, to: Vec2, line?: SightLine): boolean;
  /**
   * The vehicle a circle of `radius` swept from `from` to `to` would hit first:
   * what a shot along that line would strike (M4-6, plan D13). Undefined if a
   * wall or cover comes first, or nothing is hit. `shooter`'s own hull and
   * barrels are ignored.
   */
  firstVehicleHit(
    from: Vec2,
    to: Vec2,
    radius: number,
    shooter?: EntityId,
  ): VehicleView | undefined;
  /**
   * Where a circle of `radius` swept from `from` to `to` first touches
   * anything (wall, cover, tank, barrel), or undefined if nothing is in the
   * way. `ignore`'s own hull and barrels don't count. For the controller
   * crosshair (M5-8): it lands where a shot along that line would.
   */
  firstHitPoint(from: Vec2, to: Vec2, radius: number, ignore?: EntityId): Vec2 | undefined;
  /**
   * Where a shot from `from` meets the first piece of cover hiding `target`,
   * if all that hides it is cover `viewer` can shoot away: crates, wrecks, and
   * barricades that aren't its own side's, two pieces at most. Undefined if it
   * is in plain view, or a wall, pillar, smoke or another tank is in the way too.
   */
  breakableCover(from: Vec2, viewer: VehicleView, target: VehicleView): Vec2 | undefined;
  /**
   * Waypoints from `from` to `to` (see `Pathfinder.findPath`). With `forVehicle`,
   * cells near every *other* vehicle cost extra, so tanks route around each
   * other (plan D6). With `stealth`, so do cells `watcher` can see and cells
   * away from walls: the way round under cover. Soldiers get their own, finer
   * idea of what is open (`footGrid`). Undefined if there is no way.
   */
  findPath(
    from: Vec2,
    to: Vec2,
    forVehicle?: EntityId,
    stealth?: Stealth,
  ): readonly Vec2[] | undefined;
  /**
   * Where a lobbed shot from `shooter`'s weapon on `slot`, thrown now toward
   * `aimPoint`, would come down: short of it when cover its arc can't clear
   * is in the way (`Simulation.lobPreview`'s rules, no scatter). Undefined
   * if that weapon isn't lobbed. A sergeant asks before throwing over cover (P3).
   */
  lobLanding(shooter: EntityId, slot: WeaponSlot, aimPoint: Vec2): Vec2 | undefined;
  /** Ground that is burning now. */
  fires(): readonly Fire[];
  /** The current navigation grid (replaced when cover breaks), undefined without an arena. */
  readonly navGrid: NavGrid | undefined;
  /** The same for soldiers, who fit closer to walls and through narrower gaps. */
  readonly footGrid: NavGrid | undefined;
}
