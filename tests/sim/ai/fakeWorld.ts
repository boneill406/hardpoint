import { NavGrid } from '../../../src/sim/ai/NavGrid';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import type { Fire, SimQueries, SightLine } from '../../../src/sim/core/SimQueries';
import type { Transform } from '../../../src/sim/core/Transform';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { FOOT_GRID, NAV_GRID } from '../../../src/sim/defs/ai';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import type { WeaponSlot } from '../../../src/sim/vehicles/VehicleDef';
import type { VehicleView } from '../../../src/sim/vehicles/VehicleView';

/** Fake hulls are discs this wide (u): about a tank's half-width plus a bit. */
const HULL_RADIUS = 1;

/** A vehicle view the test can move and turn by hand. */
export interface FakeVehicle extends VehicleView {
  transform: Transform;
  linearVelocity: Vec2;
  turret: { heading: number };
  mainGunReload: number;
  utilityReload: number;
  pinned: boolean;
  flameRange: number;
  gunSpent: boolean;
  health: { current: number; max: number; depleted: boolean };
}

export function fakeVehicle(
  id: number,
  faction: Faction,
  position: Vec2,
  heading = 0,
): FakeVehicle {
  const vehicle: FakeVehicle = {
    id,
    def: INSURGENT_TANK,
    faction,
    transform: { position, heading },
    linearVelocity: Vec2.ZERO,
    angularVelocity: 0,
    health: { current: 60, max: 60, depleted: false },
    turret: { heading },
    pinned: false,
    piloted: false,
    flameRange: 0,
    gunSpent: false,
    mainGunReload: 1,
    utilityReload: 1,
    turretPivot: () => vehicle.transform.position,
  };
  return vehicle;
}

/** A 40 × 40 world with real nav-grid rules, hand-placed vehicles and a sight rule the test controls. */
export class FakeWorld implements SimQueries {
  readonly navGrid: NavGrid;
  readonly footGrid: NavGrid;
  readonly list: FakeVehicle[] = [];
  burning: readonly Fire[] = [];
  /** Decides every sight query; default: always clear. */
  sight: (from: Vec2, to: Vec2, line?: SightLine) => boolean = () => true;

  constructor(cover: readonly BoxDef[] = []) {
    const bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
    this.navGrid = new NavGrid(bounds, cover, NAV_GRID);
    this.footGrid = new NavGrid(bounds, cover, FOOT_GRID);
  }

  add(vehicle: FakeVehicle): FakeVehicle {
    this.list.push(vehicle);
    return vehicle;
  }

  /** Where a lob lands; default: right where it was aimed. */
  lobbed: (shooter: number, aimPoint: Vec2) => Vec2 | undefined = (_shooter, aimPoint) => aimPoint;

  lobLanding(shooter: number, _slot: WeaponSlot, aimPoint: Vec2): Vec2 | undefined {
    return this.lobbed(shooter, aimPoint);
  }

  fires(): readonly Fire[] {
    return this.burning;
  }

  vehicles(): readonly VehicleView[] {
    return this.list;
  }

  vehicle(id: number): VehicleView | undefined {
    return this.list.find((vehicle) => vehicle.id === id);
  }

  lineOfSight(from: Vec2, to: Vec2, line?: SightLine): boolean {
    return this.sight(from, to, line);
  }

  /**
   * Vehicles as discs of `HULL_RADIUS`: the one whose disc the swept circle
   * reaches first along the line. No cover in the fake, so nothing else blocks.
   */
  firstVehicleHit(from: Vec2, to: Vec2, radius: number, shooter?: number): VehicleView | undefined {
    const line = to.sub(from);
    const length = line.length();
    const direction = line.scale(1 / length);
    let first: { vehicle: VehicleView; along: number } | undefined;
    for (const vehicle of this.list) {
      const offset = vehicle.transform.position.sub(from);
      const along = offset.dot(direction);
      const across = offset.sub(direction.scale(along)).length();
      const reached = along >= 0 && along <= length + HULL_RADIUS;
      if (vehicle.id === shooter || !reached || across > radius + HULL_RADIUS) {
        continue;
      }
      if (first === undefined || along < first.along) {
        first = { vehicle, along };
      }
    }
    return first?.vehicle;
  }

  /** No cover or walls in the fake: only what `firstVehicleHit` would find matters to the AI. */
  firstHitPoint(): Vec2 | undefined {
    return undefined;
  }

  /** What can be shot away to see the target; default: nothing. */
  breakable: Vec2 | undefined;

  breakableCover(): Vec2 | undefined {
    return this.breakable;
  }

  /** Straight to the goal: these tests are about decisions, not routes. */
  findPath(_from: Vec2, to: Vec2): readonly Vec2[] | undefined {
    return [to];
  }
}
