import type { NavGrid } from '../ai/NavGrid';
import { Pathfinder } from '../ai/Pathfinder';
import { FIRE_AVOIDANCE, MINE_AVOIDANCE, SIGHT, VEHICLE_AVOIDANCE } from '../defs/ai';
import { Hazard } from '../hazards/Hazard';
import type { PhysicsBridge } from '../physics/PhysicsBridge';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { Vehicle } from '../vehicles/Vehicle';
import type { VehicleView } from '../vehicles/VehicleView';
import type { EntityId } from './Entity';
import type { SightLine, SimQueries } from './SimQueries';
import { segmentDistance } from './segments';
import type { Vec2 } from './Vec2';
import type { World } from './World';

/**
 * The simulation's answer to `SimQueries` (M4 plan D1). Holds references to
 * the world and physics but exposes only reads: vehicles come back typed as
 * `VehicleView`, and the queries never step, move or remove anything.
 */
export class WorldQueries implements SimQueries {
  private readonly pathfinder = new Pathfinder();

  constructor(
    private readonly world: World,
    private readonly physics: PhysicsWorld,
    private readonly bodies: PhysicsBridge,
    private readonly currentNavGrid: () => NavGrid | undefined,
  ) {}

  get navGrid(): NavGrid | undefined {
    return this.currentNavGrid();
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
    const hit = this.physics.castCircle(from, to, radius, ignore, this.ownSoldiers(shooter));
    const entity = hit === undefined ? undefined : this.bodies.entityOf(hit.body);
    return entity instanceof Vehicle ? entity : undefined;
  }

  firstHitPoint(from: Vec2, to: Vec2, radius: number, ignore?: EntityId): Vec2 | undefined {
    const body = ignore === undefined ? undefined : this.bodies.bodyOf(ignore);
    return this.physics.castCircle(from, to, radius, body, this.ownSoldiers(ignore))?.point;
  }

  /** A side's own shots pass its soldiers, so they are never in the way of its guns. */
  private ownSoldiers(id: EntityId | undefined): ((body: number) => boolean) | undefined {
    const side = id === undefined ? undefined : this.vehicle(id)?.faction;
    return side === undefined ? undefined : this.bodies.soldiers(side);
  }

  findPath(from: Vec2, to: Vec2, forVehicle?: EntityId): readonly Vec2[] | undefined {
    const grid = this.navGrid;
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
    const fires = this.world.ofType(Hazard).flatMap((hazard) =>
      hazard.fire?.alight === true
        ? [
            {
              center: hazard.transform.position,
              reach: hazard.fire.def.radius + FIRE_AVOIDANCE.margin,
            },
          ]
        : [],
    );
    const mines = this.minesSeenBy(forVehicle);
    if (others.length === 0 && fires.length === 0 && mines.length === 0) {
      return this.pathfinder.findPath(grid, from, to);
    }
    const { radius, cost } = VEHICLE_AVOIDANCE;
    return this.pathfinder.findPath(grid, from, to, (cell) => {
      const center = grid.centerOf(cell);
      const nearTank = others.some((position) => position.distanceTo(center) < radius);
      const nearFire = fires.some((fire) => fire.center.distanceTo(center) < fire.reach);
      const nearMine = mines.some((mine) => mine.center.distanceTo(center) < mine.reach);
      return (
        (nearTank ? cost : 0) +
        (nearFire ? FIRE_AVOIDANCE.cost : 0) +
        (nearMine ? MINE_AVOIDANCE.cost : 0)
      );
    });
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
