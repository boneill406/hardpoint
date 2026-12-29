import { Prop } from '../arena/Prop';
import { Exposure } from '../ai/Exposure';
import type { Cell, NavGrid } from '../ai/NavGrid';
import { Pathfinder, type CellCost } from '../ai/Pathfinder';
import {
  FIRE_AVOIDANCE,
  MINE_AVOIDANCE,
  SIGHT,
  SOLDIER_AVOIDANCE,
  VEHICLE_AVOIDANCE,
} from '../defs/ai';
import { Hazard } from '../hazards/Hazard';
import type { PhysicsBridge } from '../physics/PhysicsBridge';
import type { BodyHandle, PhysicsWorld } from '../physics/PhysicsWorld';
import { Vehicle } from '../vehicles/Vehicle';
import type { WeaponSlot } from '../vehicles/VehicleDef';
import type { VehicleView } from '../vehicles/VehicleView';
import type { EntityId } from './Entity';
import type { Fire, SightLine, SimQueries, Stealth } from './SimQueries';
import { segmentDistance } from './segments';
import type { Vec2 } from './Vec2';
import type { World } from './World';

const KEPT_EXPOSURES = 4;
/** The most pieces of cover between a tank and its target that it still tries to shoot away. */
const SHOT_THROUGH = 2;
/** A tank's path ending this far (u) or more short of its goal tries the way through wrecks (W6). */
const SHOVE_SHORTFALL = 1.5;

/**
 * The simulation's answer to `SimQueries` (M4 plan D1). Holds references to
 * the world and physics but exposes only reads: vehicles come back typed as
 * `VehicleView`, and the queries never step, move or remove anything.
 */
export class WorldQueries implements SimQueries {
  private readonly pathfinder = new Pathfinder();
  /** The last few answers to "what can it see from there": a squad asks the same one over and over. */
  private exposures: Exposure[] = [];

  constructor(
    private readonly world: World,
    private readonly physics: PhysicsWorld,
    private readonly bodies: PhysicsBridge,
    private readonly currentNavGrid: () => NavGrid | undefined,
    private readonly currentFootGrid: () => NavGrid | undefined,
    private readonly currentShoveGrid: () => NavGrid | undefined,
    private readonly lob: (shooter: EntityId, slot: WeaponSlot, aimPoint: Vec2) => Vec2 | undefined,
  ) {}

  lobLanding(shooter: EntityId, slot: WeaponSlot, aimPoint: Vec2): Vec2 | undefined {
    return this.lob(shooter, slot, aimPoint);
  }

  get navGrid(): NavGrid | undefined {
    return this.currentNavGrid();
  }

  get footGrid(): NavGrid | undefined {
    return this.currentFootGrid();
  }

  vehicles(): readonly VehicleView[] {
    return this.world.ofType(Vehicle);
  }

  vehicle(id: EntityId): VehicleView | undefined {
    const entity = this.world.get(id);
    return entity instanceof Vehicle ? entity : undefined;
  }

  lineOfSight(from: Vec2, to: Vec2, line: SightLine = {}): boolean {
    if (line.throughSmoke !== true && this.smokeCrosses(from, to)) {
      return false;
    }
    const ignore = line.viewer === undefined ? undefined : this.bodies.bodyOf(line.viewer);
    // Nobody hides behind a soldier.
    const skip = this.bodies.soldiers(undefined, line.target);
    const hit = this.physics.castCircle(from, to, SIGHT.radius, ignore, skip);
    if (hit === undefined) {
      return true;
    }
    return line.target !== undefined && this.bodies.entityOf(hit.body)?.id === line.target;
  }

  /**
   * True if any smoke screen lies across the line (walker spike): it blocks
   * sight only, so shots (`firstVehicleHit`, `firstHitPoint`) ignore it. A
   * line starting or ending inside a cloud is blocked too: you can't see out.
   */
  private smokeCrosses(from: Vec2, to: Vec2): boolean {
    return this.world.ofType(Hazard).some((hazard) => {
      const smoke = hazard.smoke;
      const center = hazard.transform.position;
      return smoke !== undefined && segmentDistance(from, to, center, center) < smoke.radius;
    });
  }

  firstVehicleHit(
    from: Vec2,
    to: Vec2,
    radius: number,
    shooter?: EntityId,
  ): VehicleView | undefined {
    const ignore = shooter === undefined ? undefined : this.bodies.bodyOf(shooter);
    const hit = this.physics.castCircle(from, to, radius, ignore);
    const entity = hit === undefined ? undefined : this.bodies.entityOf(hit.body);
    return entity instanceof Vehicle ? entity : undefined;
  }

  firstHitPoint(from: Vec2, to: Vec2, radius: number, ignore?: EntityId): Vec2 | undefined {
    const body = ignore === undefined ? undefined : this.bodies.bodyOf(ignore);
    return this.physics.castCircle(from, to, radius, body)?.point;
  }

  breakableCover(from: Vec2, viewer: VehicleView, target: VehicleView): Vec2 | undefined {
    const to = target.transform.position;
    if (this.smokeCrosses(from, to)) {
      return undefined;
    }
    const soldiers = this.bodies.soldiers(undefined, target.id);
    const passed = new Set<BodyHandle>();
    const skip = (body: BodyHandle): boolean => passed.has(body) || soldiers(body);
    let first: Vec2 | undefined;
    // One cast for each piece, and a last one that must reach the target.
    for (let pieces = 0; pieces <= SHOT_THROUGH; pieces++) {
      const hit = this.physics.castCircle(
        from,
        to,
        SIGHT.radius,
        this.bodies.bodyOf(viewer.id),
        skip,
      );
      const entity = hit === undefined ? undefined : this.bodies.entityOf(hit.body);
      if (hit === undefined || entity?.id === target.id) {
        return first;
      }
      if (!(entity instanceof Prop) || !this.shootsAway(entity, viewer)) {
        return undefined;
      }
      first ??= hit.point;
      passed.add(hit.body);
    }
    return undefined;
  }

  /** Cover a cannon can remove that isn't this side's own barricade. */
  private shootsAway(prop: Prop, viewer: VehicleView): boolean {
    const owner = prop.owner === undefined ? undefined : this.vehicle(prop.owner);
    return (prop.destructible || prop.health !== undefined) && owner?.faction !== viewer.faction;
  }

  findPath(
    from: Vec2,
    to: Vec2,
    forVehicle?: EntityId,
    stealth?: Stealth,
  ): readonly Vec2[] | undefined {
    const onFoot = forVehicle !== undefined && this.vehicle(forVehicle)?.def.infantry !== undefined;
    const grid = onFoot ? this.footGrid : this.navGrid;
    if (grid === undefined) {
      return undefined;
    }
    const others =
      forVehicle === undefined
        ? []
        : this.world
            .ofType(Vehicle)
            .filter((vehicle) => vehicle.id !== forVehicle && vehicle.infantry === undefined)
            .map((vehicle) => vehicle.transform.position);
    const men = onFoot ? [] : this.ownSoldiersSeenBy(forVehicle);
    const fires = this.fires().map(({ center, radius }) => ({
      center,
      reach: radius + FIRE_AVOIDANCE.margin,
    }));
    // A tank may drive through if it must; for a man there is hardly a worse way to go.
    const fireCost = onFoot ? FIRE_AVOIDANCE.onFoot : FIRE_AVOIDANCE.cost;
    const mines = this.minesSeenBy(forVehicle);
    const exposure = stealth && this.exposureTo(stealth.watcher, grid);
    const clear =
      others.length === 0 && men.length === 0 && fires.length === 0 && mines.length === 0;
    if (clear && exposure === undefined) {
      const path = this.pathfinder.findPath(grid, from, to);
      return onFoot ? path : this.orShove(path, from, to);
    }
    const { radius, cost } = VEHICLE_AVOIDANCE;
    const costOn =
      (on: NavGrid) =>
      (cell: Cell): number => {
        const center = on.centerOf(cell);
        const nearTank = others.some((position) => position.distanceTo(center) < radius);
        const nearMan = men.some((man) => man.distanceTo(center) < SOLDIER_AVOIDANCE.radius);
        const nearFire = fires.some((fire) => fire.center.distanceTo(center) < fire.reach);
        const nearMine = mines.some((mine) => mine.center.distanceTo(center) < mine.reach);
        return (
          (nearTank ? cost : 0) +
          (nearMan ? SOLDIER_AVOIDANCE.cost : 0) +
          (nearFire ? fireCost : 0) +
          (nearMine ? MINE_AVOIDANCE.cost : 0) +
          (exposure !== undefined && stealth !== undefined ? exposure.cost(cell, stealth.def) : 0)
        );
      };
    const path = this.pathfinder.findPath(grid, from, to, costOn(grid));
    return onFoot ? path : this.orShove(path, from, to, costOn);
  }

  /**
   * A tank that can't get to `to` (no path, or one that stops short) takes a
   * way through the wrecks if there is one (W6): it shoves them aside as it
   * goes. Only then, so tanks still drive round wrecks when they can.
   */
  private orShove(
    path: readonly Vec2[] | undefined,
    from: Vec2,
    to: Vec2,
    costOn?: (grid: NavGrid) => CellCost,
  ): readonly Vec2[] | undefined {
    const grid = this.navGrid;
    const shove = this.currentShoveGrid();
    const end = path?.at(-1) ?? from;
    if (shove === undefined || shove === grid || end.distanceTo(to) <= SHOVE_SHORTFALL) {
      return path;
    }
    const through = this.pathfinder.findPath(shove, from, to, costOn?.(shove));
    const reaches = through?.at(-1);
    return reaches !== undefined && reaches.distanceTo(to) < end.distanceTo(to) ? through : path;
  }

  fires(): readonly Fire[] {
    return this.world
      .ofType(Hazard)
      .flatMap(({ fire, transform }) =>
        fire?.alight === true ? [{ center: transform.position, radius: fire.def.radius }] : [],
      );
  }

  /** Worked out once per watcher's cell, until cover breaks or it moves on. */
  private exposureTo(watcher: Vec2, grid: NavGrid): Exposure {
    const cell = grid.cellAt(watcher);
    const from = cell === undefined ? watcher : grid.centerOf(cell);
    const known = this.exposures.find(
      (exposure) => exposure.grid === grid && exposure.watcher.distanceTo(from) < 1e-6,
    );
    if (known !== undefined) {
      return known;
    }
    const exposure = new Exposure(grid, from);
    this.exposures = [exposure, ...this.exposures].slice(0, KEPT_EXPOSURES);
    return exposure;
  }

  /** Where the men of `forVehicle`'s own side are that it can see: it drives around them. */
  private ownSoldiersSeenBy(forVehicle: EntityId | undefined): readonly Vec2[] {
    const viewer = forVehicle === undefined ? undefined : this.vehicle(forVehicle);
    if (viewer === undefined) {
      return [];
    }
    return this.vehicles()
      .filter((man) => man.def.infantry !== undefined && man.faction === viewer.faction)
      .filter((man) =>
        this.lineOfSight(viewer.transform.position, man.transform.position, {
          viewer: viewer.id,
          target: man.id,
        }),
      )
      .map((man) => man.transform.position);
  }

  /**
   * Mines that would go off under `forVehicle` (another side's) and that it
   * can see from where it is (Brendan: it avoids the mines in sight).
   */
  private minesSeenBy(
    forVehicle: EntityId | undefined,
  ): { readonly center: Vec2; readonly reach: number }[] {
    const viewer = forVehicle === undefined ? undefined : this.world.get(forVehicle);
    if (!(viewer instanceof Vehicle)) {
      return [];
    }
    const from = viewer.transform.position;
    return this.world.ofType(Hazard).flatMap((hazard) => {
      const mine = hazard.mine;
      const center = hazard.transform.position;
      if (
        mine === undefined ||
        mine.faction === viewer.faction ||
        !this.lineOfSight(from, center, { viewer: viewer.id })
      ) {
        return [];
      }
      return [{ center, reach: mine.def.triggerRadius + MINE_AVOIDANCE.margin }];
    });
  }
}
