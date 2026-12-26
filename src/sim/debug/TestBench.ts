import { burnOutWreck, standingWrecks } from '../arena/burnOutWreck';
import { Prop } from '../arena/Prop';
import { closestPointOnHull } from '../combat/splash';
import type { SimDebugAction } from '../core/SimDebugAction';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { ModeContext } from '../modes/GameMode';
import { GateSpawner } from '../modes/GateSpawner';
import { openGround } from '../modes/openGround';
import type { EnemyDef, WaveSurvivalDef } from '../modes/WaveDef';
import type { WaveSurvivalMode } from '../modes/WaveSurvivalMode';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import { Vehicle } from '../vehicles/Vehicle';
import type { HullDef } from '../vehicles/VehicleDef';

/** What the bench may do beyond a mode: what only the simulation can (its damage and nav grids). */
export interface BenchContext extends ModeContext {
  /** Destroys `vehicle` at once, as a hit would (its explosion or fall); `wreck: false`, it leaves none. */
  destroy(vehicle: Vehicle, wreck: boolean): void;
  /** Cover came or went: the nav grids are rebuilt. */
  coverChanged(): void;
}

export interface TestBenchOptions {
  /** How gate spawns warn and where they come out (the wave run's own numbers). */
  readonly gates: Pick<WaveSurvivalDef, 'timing' | 'slots'>;
  /** The wave run, for holding and skipping; undefined outside one. */
  readonly waves?: WaveSurvivalMode;
  /** Invincible from the start (`?invincible=on`). */
  readonly invincible?: boolean;
}

/** How far (u) from where you click an enemy may be put, looking for open ground. */
const SEARCH_RADIUS = 8;
/** Rings tried that far out, this far apart (u). */
const SEARCH_STEP = 0.5;
/** Spots tried round each ring. */
const SEARCH_SPOKES = 16;
/** A unit this near (u) a piece of cover coming back is in its way. */
const COVER_MARGIN = 0.3;

/**
 * The playtest panel's changes to the game (`ui/TestPanel`): invincible,
 * refill, spawns at a point or a gate, killing every enemy, putting the cover
 * back, and holding or skipping waves. Each arrives as a `SimDebugAction`
 * inside a tick (CLAUDE.md rule 3), so the game changes only there.
 */
export class TestBench {
  private readonly spawner: GateSpawner;
  private invincible: boolean;
  /** Cover to stand up once the units in its way have gone (end of the tick). */
  private comingBack: Prop[] = [];

  constructor(private readonly options: TestBenchOptions) {
    this.spawner = new GateSpawner(options.gates);
    this.invincible = options.invincible ?? false;
  }

  /** Whether your vehicles are invincible now. */
  get isInvincible(): boolean {
    return this.invincible;
  }

  /** At the start of the tick: one of the panel's actions. */
  apply(action: SimDebugAction, context: BenchContext): void {
    switch (action.kind) {
      case 'refit':
        break;
      case 'invincible':
        this.invincible = action.on;
        this.keepInvincible(context);
        break;
      case 'refill':
        yours(context).forEach((vehicle) => vehicle.health.repair(vehicle.health.max));
        break;
      case 'spawn':
        this.spawnNear(context, action.enemy, action.at, action.facing);
        break;
      case 'spawnAtGate':
        this.spawner.bringIn([action.enemy], context.tick);
        break;
      case 'killEnemies':
        enemies(context).forEach((vehicle) => context.destroy(vehicle, true));
        break;
      case 'resetCover':
        this.resetCover(context);
        break;
      case 'holdWaves':
        this.options.waves?.hold(action.on);
        break;
      case 'skipWave':
        this.skipWave(context);
        break;
    }
  }

  /**
   * After the tick's removals: cover comes back where the units in its way
   * have gone, gate spawns come due, and vehicles of yours that are new
   * (a respawn) are made invincible too.
   */
  update(context: BenchContext): void {
    if (this.comingBack.length > 0) {
      this.comingBack.forEach((prop) => context.world.add(prop));
      this.comingBack = [];
      context.coverChanged();
    }
    if (this.spawner.remaining > 0) {
      const player = yours(context)[0]?.transform.position ?? Vec2.ZERO;
      this.spawner.update(context, context.tick, player);
    }
    this.keepInvincible(context);
  }

  private keepInvincible(context: ModeContext): void {
    const floor = this.invincible ? 1 : 0;
    yours(context).forEach((vehicle) => {
      if (vehicle.def.invincible !== true) {
        vehicle.health.floor = floor;
      }
    });
  }

  private spawnNear(context: ModeContext, enemy: EnemyDef, at: Vec2, facing: Vec2): void {
    const open = openGround(
      context.arena,
      context.world.ofType(Prop),
      context.world.ofType(Vehicle),
    );
    const transform = roomFor(enemy.vehicle.hull, at, facing, open);
    if (transform !== undefined) {
      this.spawner.putDown(context, enemy, transform);
    }
  }

  /**
   * The arena's cover as the run began: every wreck burns out, every
   * barricade comes down, and each pillar or crate missing stands again,
   * unless your vehicle is in its spot. Anything else there dies, leaving no wreck.
   */
  private resetCover(context: BenchContext): void {
    const { world, events, arena } = context;
    standingWrecks(world).forEach((wreck) => burnOutWreck(world, events, wreck));
    for (const barricade of world.ofType(Prop).filter((prop) => prop.kind === 'barricade')) {
      events.emit('BarricadeLowered', {
        barricade: barricade.id,
        point: barricade.transform.position,
      });
      world.remove(barricade.id);
    }
    const standing = world.ofType(Prop);
    const vehicles = world.ofType(Vehicle).filter((vehicle) => !vehicle.health.depleted);
    for (const prop of arena.coverProps()) {
      const there = standing.some(
        (other) =>
          other.kind === prop.kind &&
          other.transform.position.distanceTo(prop.transform.position) < 1e-6,
      );
      const inTheWay = vehicles.filter((vehicle) => overlaps(vehicle, prop));
      if (there || inTheWay.some(isYours)) {
        continue;
      }
      inTheWay.forEach((vehicle) => context.destroy(vehicle, false));
      this.comingBack.push(prop);
    }
    context.coverChanged();
  }

  private skipWave(context: BenchContext): void {
    const waves = this.options.waves;
    if (waves === undefined) {
      return;
    }
    for (const id of waves.waveEnemies) {
      const vehicle = context.world.get(id);
      if (vehicle instanceof Vehicle) {
        context.destroy(vehicle, true);
      }
    }
    waves.skip(context);
  }
}

function isYours(vehicle: Vehicle): boolean {
  return vehicle.controller instanceof PlayerController;
}

/** Your vehicles: those a player drives (not your sentries). */
function yours(context: ModeContext): Vehicle[] {
  return context.world.ofType(Vehicle).filter(isYours);
}

/** Every vehicle of another side than yours, still standing. */
function enemies(context: ModeContext): Vehicle[] {
  return context.world
    .ofType(Vehicle)
    .filter((vehicle) => vehicle.faction !== 'player' && !vehicle.health.depleted);
}

/**
 * The nearest place to `at` where a vehicle of `hull` fits, facing `facing`:
 * rings outward until one has room, or undefined within `SEARCH_RADIUS`.
 */
export function roomFor(
  hull: HullDef,
  at: Vec2,
  facing: Vec2,
  open: (point: Vec2) => boolean,
): Transform | undefined {
  for (let radius = 0; radius <= SEARCH_RADIUS; radius += SEARCH_STEP) {
    const spokes = radius === 0 ? 1 : SEARCH_SPOKES;
    for (let i = 0; i < spokes; i++) {
      const position = at.add(Vec2.fromHeading((i / spokes) * 2 * Math.PI).scale(radius));
      const toward = facing.sub(position);
      const heading = toward.length() > 1e-6 ? toward.heading() : 0;
      const transform = { position, heading };
      if (hullPoints(hull, transform).every(open)) {
        return transform;
      }
    }
  }
  return undefined;
}

/** The hull's corners, edge midpoints and center, placed at `transform`. */
function hullPoints(hull: HullDef, transform: Transform): Vec2[] {
  const halfLength = hull.shape === 'circle' ? hull.width / 2 : hull.length / 2;
  const halfWidth = hull.width / 2;
  const forward = Vec2.fromHeading(transform.heading);
  const right = Vec2.fromHeading(transform.heading + Math.PI / 2);
  const points: Vec2[] = [];
  for (const along of [-halfLength, 0, halfLength]) {
    for (const across of [-halfWidth, 0, halfWidth]) {
      points.push(transform.position.add(forward.scale(along)).add(right.scale(across)));
    }
  }
  return points;
}

/** Whether `vehicle` stands in (or within `COVER_MARGIN` of) the spot `prop` would take. */
function overlaps(vehicle: Vehicle, prop: Prop): boolean {
  const box = { width: prop.size.width, length: prop.size.depth };
  const nearBox = (point: Vec2): boolean =>
    closestPointOnHull(box, prop.transform, point).distanceTo(point) < COVER_MARGIN;
  const inHull = (point: Vec2): boolean =>
    closestPointOnHull(vehicle.def.hull, vehicle.transform, point).distanceTo(point) < 1e-6;
  const boxAsHull = { shape: 'box' as const, ...box };
  return (
    hullPoints(vehicle.def.hull, vehicle.transform).some(nearBox) ||
    hullPoints(boxAsHull, prop.transform).some(inHull)
  );
}
