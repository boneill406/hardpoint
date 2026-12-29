import { burnOutWreck, standingWrecks } from '../arena/burnOutWreck';
import { Prop } from '../arena/Prop';
import { closestPointOnHull } from '../combat/splash';
import type { EntityId } from '../core/Entity';
import type { RefitAction, SimDebugAction } from '../core/SimDebugAction';
import type { WeaponDef } from '../combat/WeaponDef';
import { Vec2 } from '../core/Vec2';
import type { ModeContext } from '../modes/GameMode';
import { GateSpawner } from '../modes/GateSpawner';
import { openGround } from '../modes/openGround';
import { hullPoints, roomFor } from '../modes/roomFor';
import type { EnemyDef, WaveSurvivalDef } from '../modes/WaveDef';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import { playerVehicleById } from '../defs/playerVehicles';
import { armedVehicle } from '../vehicles/armedVehicle';
import { Vehicle } from '../vehicles/Vehicle';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { PlayerId } from '../vehicles/VehicleCommand';

/** What the bench may do beyond a mode: what only the simulation can (its damage and nav grids). */
export interface BenchContext extends ModeContext {
  /** Destroys `vehicle` at once, as a hit would (its explosion or fall); `wreck: false`, it leaves none. */
  destroy(vehicle: Vehicle, wreck: boolean): void;
  /** Cover came or went: the nav grids are rebuilt. */
  coverChanged(): void;
}

/** What the bench holds and skips: a run of waves (`WaveSurvivalMode`, `CampaignMode`). */
export interface WaveControls {
  hold(on: boolean): void;
  /** The players' answer at a checkpoint. */
  choose(context: ModeContext, keepGoing: boolean): void;
  /** This wave's enemies still in the world. */
  readonly waveEnemies: readonly EntityId[];
  skip(context: ModeContext): void;
}

/** Where the bench hands a player's card pick, and the weapons they have unlocked: the campaign. */
export interface CardPicker {
  pick(context: ModeContext, player: PlayerId, card: string): void;
  unlock(player: PlayerId, weapons: readonly string[]): void;
}

/** Who plays a player's boost (boosts plan B3): a wave run or the campaign. */
export interface BoostPlayer {
  boost(context: ModeContext, player: PlayerId, boost: string): void;
}

/** Who keeps the players' vehicles and weapons in a run (`Team`, through its mode): changes to them go through it. */
export interface LoadoutKeeper {
  /** Records `weapon` on `vehicle` if it is a player's, and returns what to fit (their boons in it). */
  fitting(vehicle: EntityId, hardpoint: string, weapon: WeaponDef): WeaponDef;
  /** `player` drives `vehicle` from now on, in place of what they have. */
  drive(context: ModeContext, player: PlayerId, vehicle: VehicleDef): void;
}

export interface TestBenchOptions {
  /** How gate spawns warn and where they come out (the wave run's own numbers). */
  readonly gates: Pick<WaveSurvivalDef, 'timing' | 'slots'>;
  /** The run of waves, for holding and skipping; undefined outside one. */
  readonly waves?: WaveControls;
  /** The campaign, for card picks; undefined outside it. */
  readonly cards?: CardPicker;
  /** Where a player's boost goes: the run's mode; undefined outside a run. */
  readonly boosts?: BoostPlayer;
  /** The run's players' weapons, for the weapon picker's refits; undefined outside a run. */
  readonly loadouts?: LoadoutKeeper;
  /** Invincible from the start (`?invincible=on`). */
  readonly invincible?: boolean;
}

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

  /** The weapon a refit fits: the one asked for, or as the run's players' keeper has it. */
  fitting(action: RefitAction): WeaponDef {
    return (
      this.options.loadouts?.fitting(action.vehicle, action.hardpoint, action.weapon) ??
      action.weapon
    );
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
      case 'checkpoint':
        this.options.waves?.choose(context, action.keepGoing);
        break;
      case 'pickCard':
        this.options.cards?.pick(context, action.player, action.card);
        break;
      case 'unlocks':
        this.options.cards?.unlock(action.player, action.weapons);
        break;
      case 'boost':
        this.options.boosts?.boost(context, action.player, action.boost);
        break;
      case 'drive': {
        const chosen = playerVehicleById(action.vehicle);
        if (chosen !== undefined) {
          const armed = armedVehicle(chosen.vehicle, action.weapons, action.livery);
          this.options.loadouts?.drive(context, action.player, armed);
        }
        break;
      }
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
      const players = yours(context).map((vehicle) => vehicle.transform.position);
      this.spawner.update(context, context.tick, players.length > 0 ? players : [Vec2.ZERO]);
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
