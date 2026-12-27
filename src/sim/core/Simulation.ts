import { meet } from '../vehicles/runOver';
import { NavGrid } from '../ai/NavGrid';
import type { BoxDef } from '../arena/ArenaDef';
import { Arena } from '../arena/Arena';
import { Prop } from '../arena/Prop';
import type { WreckDeath } from '../arena/Prop';
import { burnOutWreck, standingWrecks } from '../arena/burnOutWreck';
import { WRECKS } from '../defs/wrecks';
import type { FaceRule } from '../combat/ArmorDef';
import { DamageResolver } from '../combat/DamageResolver';
import { Projectile, type ArcLaunch } from '../combat/Projectile';
import {
  firstBlockingBox,
  insideFloor,
  lobApex,
  lobLanding,
  type ArcShape,
} from '../combat/landing';
import { PROP_HEIGHT } from '../defs/arenas';
import type { Shot, WeaponMount } from '../combat/WeaponMount';
import { closestPointOnHull, splashDamage } from '../combat/splash';
import { hullInCone } from '../combat/cone';
import { beamIntensity } from '../combat/beam';
import type { BarricadeDeployDef, SentryDeployDef, WeaponDef } from '../combat/WeaponDef';
import { sentrySpot } from '../combat/sentrySpot';
import { barricadeSpot } from '../combat/barricadeSpot';
import { Health } from '../combat/Health';
import { angleDelta } from './angles';
import type { Transform } from './Transform';
import { SentryController } from '../vehicles/controllers/SentryController';
import { createVehicle } from '../vehicles/VehicleFactory';
import { Hazard } from '../hazards/Hazard';
import { FirePatch } from '../hazards/FirePatch';
import { Mine } from '../hazards/Mine';
import { Smoke, type SmokeDef } from '../hazards/Smoke';
import { wayOut } from '../ai/fireSense';
import { FOOT_GRID, NAV_GRID } from '../defs/ai';
import { capsuleAxis, segmentDistance } from './segments';
import type { ArenaDef } from '../arena/ArenaDef';
import { PhysicsBridge } from '../physics/PhysicsBridge';
import type { BodyHandle, CastHit, PhysicsWorld, Segment } from '../physics/PhysicsWorld';
import type { GameMode, ModeContext } from '../modes/GameMode';
import { Vehicle } from '../vehicles/Vehicle';
import { triggerHeld, type PlayerId, type VehicleCommand } from '../vehicles/VehicleCommand';
import type { WeaponSlot } from '../vehicles/VehicleDef';
import type { Entity, EntityId, EntitySnapshot } from './Entity';
import { EventBus } from './EventBus';
import { Rng } from './Rng';
import type { SimDebugAction } from './SimDebugAction';
import type { BenchContext, TestBench } from '../debug/TestBench';
import type { SimEvents } from './SimEvents';
import { Vec2 } from './Vec2';
import { TICK_SECONDS } from './time';
import { World } from './World';
import type { Fire, SimQueries } from './SimQueries';
import { WorldQueries } from './WorldQueries';

/** Radius (u) of the line a blast checks to each vehicle: thin, so only real cover blocks it. */
const SPLASH_RAY_RADIUS = 0.02;
/** A laser's line (u): thin, so it slips past what it visibly misses. */
const BEAM_RADIUS = 0.03;

/** One tick of a beam (`Simulation.castBeam`). */
interface BeamShot {
  /** How far it got along its line (u): its range, or where it stopped. */
  readonly reach: number;
  readonly hit?: CastHit;
  readonly target?: Vehicle;
}
/** Tanks a splash line may pass through on its way to a target (more is unheard of). */
const MAX_SPLASH_PASSES = 4;

/** Bodies one projectile sweep may pass (its shooter, then what it pierces); more is unheard of. */
const MAX_SWEEP_PASSES = 12;

/** How far `point` is along `from` → `to`, 0 … 1 (0 for a zero-length path). */
function fractionAlong(from: Vec2, to: Vec2, point: Vec2): number {
  const length = from.distanceTo(to);
  return length > 0 ? from.distanceTo(point) / length : 0;
}
/** A lobbed shot lands at least this far (u) beyond its own radius from walls and cover. */
const LANDING_CLEARANCE = 0.05;

/** A turn may not deepen a barrel's overlap by more than this (u): float noise only. */
const DEPTH_EPSILON = 1e-4;

export interface SimulationOptions {
  /** Seeds the simulation's only random source; same seed + commands → same game. */
  readonly seed: number;
  /** Owned by the simulation from now on: stepped every tick, freed by `dispose()`. */
  readonly physics: PhysicsWorld;
  /** The arena to play in. Its props are spawned first, before `populate`. Optional so unit tests can use an empty world. */
  readonly arena?: ArenaDef;
  /** Adds the starting entities. Runs inside the constructor, so their spawn events are queued. */
  readonly populate?: (simulation: Simulation) => void;
  /**
   * The rules of the run (M5): spawns, progression, win and lose. Needs an
   * arena. Starts after `populate`; updated at the end of every tick.
   */
  readonly mode?: GameMode;
  /** Overrides every vehicle's armor face rule (`?armor=`, M3 plan D5); omitted = each def's own. */
  readonly armorRule?: FaceRule;
  /** Destroyed tanks and Humvees leave wrecks (wrecks plan W1); `false` = they vanish (`?wrecks=off`). Default true. */
  readonly wrecks?: boolean;
  /** Carries out the playtest panel's actions (`TestBench`); without one they are ignored. */
  readonly bench?: TestBench;
}

/** The whole simulation state as plain numbers: equal snapshots mean equal games. */
export interface SimSnapshot {
  readonly tick: number;
  readonly rngState: number;
  readonly entities: readonly EntitySnapshot[];
}

/** Where a lobbed shot fired now would come down (`Simulation.lobPreview`, P6b). */
export interface LobPreview {
  readonly origin: Vec2;
  readonly landing: Vec2;
  /** Its arc's heights, for `arcHeight`. */
  readonly shape: ArcShape;
}

/**
 * The game rules, advanced in fixed 60 Hz ticks. `tick(commands)` is the only
 * way simulation state changes (CLAUDE.md rule 3); the app calls it 0..n times
 * per frame as `FixedClock` decides, then flushes `events`.
 */
export class Simulation {
  readonly world: World;
  readonly events = new EventBus<SimEvents>();
  readonly rng: Rng;
  readonly arena: Arena | undefined;
  private readonly physics: PhysicsWorld;
  private readonly bodies: PhysicsBridge;
  private readonly damage: DamageResolver;
  private readonly worldQueries: WorldQueries;
  private readonly fuelFires: { readonly carrier: Vehicle; readonly attacker: EntityId }[] = [];
  /** This tick's killing hits, by the vehicle they destroyed: its wreck records how it died. */
  private readonly killingBlows = new Map<EntityId, WreckDeath>();
  private nav: NavGrid | undefined;
  /** The same obstacles for soldiers, who need less room. */
  private footNav: NavGrid | undefined;
  /** The vehicles' grid with no wrecks (W6): a way for a tank that can't get round, shoving them aside. */
  private shoveNav: NavGrid | undefined;
  /** Set when cover is destroyed; the grid is rebuilt once at the end of the tick. */
  private navStale = false;
  /** Props the grid was built round. */
  private navProps = 0;
  /** Where each movable prop (a wreck, W6) stood when the nav grids were last built. */
  private navPlaces = new Map<EntityId, Transform>();
  /** Each continuous weapon's current burst (`vehicle:hardpoint` → burst number and the last tick it fired). */
  private readonly bursts = new Map<string, { burst: number; tick: number }>();
  private burstCount = 0;
  /** Sentry deployer presses refused for lack of room (`vehicle:hardpoint`), held until released. */
  private readonly blockedPresses = new Set<string>();
  private ticks = 0;
  private readonly mode: GameMode | undefined;
  private readonly wrecks: boolean;
  private readonly bench: TestBench | undefined;
  /** Vehicles the bench destroyed that leave no wreck (cover came back where they stood). */
  private readonly noWreck = new Set<EntityId>();

  constructor(options: SimulationOptions) {
    this.rng = new Rng(options.seed);
    this.physics = options.physics;
    this.world = new World(this.events);
    this.bodies = new PhysicsBridge(this.physics);
    this.damage = new DamageResolver(options.armorRule);
    this.wrecks = options.wrecks ?? true;
    this.bench = options.bench;
    this.worldQueries = new WorldQueries(
      this.world,
      this.physics,
      this.bodies,
      () => this.nav,
      () => this.footNav,
      () => this.shoveNav,
      (shooter, slot, aimPoint) => this.lobLandingFor(shooter, slot, aimPoint),
    );
    this.arena = options.arena === undefined ? undefined : new Arena(options.arena);
    if (this.arena !== undefined) {
      this.addWalls(this.arena);
      this.arena.spawnProps(this.world);
      this.buildNavGrids(this.arena);
    }
    options.populate?.(this);
    this.mode = options.mode;
    if (this.mode !== undefined) {
      this.mode.start(this.modeContext());
    }
  }

  /**
   * Where tanks can drive (M4 plan D2), or undefined without an arena. A new
   * grid after cover breaks, so a reference taken earlier is a past snapshot.
   */
  get navGrid(): NavGrid | undefined {
    return this.nav;
  }

  /**
   * The same read-only view controllers get (M5-8): the app uses it for
   * presentation that must match the game's own shapes, such as where the
   * controller crosshair lands. Reading it can never change the game.
   */
  get queries(): SimQueries {
    return this.worldQueries;
  }

  /** Completed ticks since the simulation started. */
  get tickCount(): number {
    return this.ticks;
  }

  /**
   * Advances the game by one fixed step. `commands` holds each human player's
   * input for this tick; controllers pick out their own (`PlayerController`, M2-2).
   * The phase order is the tick order in architecture.md §5. `debug` holds
   * debug changes (walker spike weapon picker), applied first.
   */
  tick(
    commands: ReadonlyMap<PlayerId, VehicleCommand>,
    debug: readonly SimDebugAction[] = [],
  ): void {
    for (const entity of this.world.all()) {
      entity.saveTransform();
    }
    this.applyDebug(debug);
    const vehicles = this.world.ofType(Vehicle);
    for (const vehicle of vehicles) {
      vehicle.applyCommand(
        vehicle.controller.decide({
          tick: this.ticks,
          commands,
          vehicle,
          world: this.worldQueries,
        }),
      );
    }
    for (const vehicle of vehicles) {
      vehicle.drive(TICK_SECONDS);
      vehicle.stopAtHulls(vehicles, TICK_SECONDS);
    }
    this.bodies.sync(this.world);
    this.bodies.pushVelocities(vehicles);
    this.physics.step(TICK_SECONDS);
    this.bodies.pullState(vehicles);
    this.bodies.pullProps(this.world.ofType(Prop));
    this.runOverSoldiers(vehicles);
    this.crushUnderWrecks(vehicles);
    for (const vehicle of vehicles) {
      const depthNow = this.barrelDepth(vehicle, vehicle.turret.heading);
      vehicle.aimTurret(
        TICK_SECONDS,
        (heading) => this.barrelDepth(vehicle, heading) <= depthNow + DEPTH_EPSILON,
      );
      this.checkMuzzleClearance(vehicle);
    }
    for (const vehicle of vehicles) {
      this.paintTargets(vehicle);
    }
    for (const vehicle of vehicles) {
      this.releaseBlockedPresses(vehicle);
      const mayFire = (mount: WeaponMount): boolean => this.roomToDeploy(vehicle, mount);
      for (const shot of vehicle.fireWeapons(TICK_SECONDS, this.rng, mayFire)) {
        const burst = this.burstOf(vehicle, shot);
        const beam = this.castBeam(vehicle, shot);
        const reach = beam?.reach ?? this.flameReach(vehicle, shot);
        this.events.emit('ShotFired', {
          shooter: vehicle.id,
          slot: shot.mount.hardpoint.trigger,
          hardpoint: shot.mount.hardpoint.id,
          weapon: shot.mount.weapon.def.name,
          origin: shot.origin,
          heading: shot.heading,
          ...(burst === undefined ? {} : { burst }),
          ...(reach === undefined ? {} : { reach }),
        });
        if (beam !== undefined) {
          this.burnWithBeam(vehicle, shot, beam, burst ?? 0);
          continue;
        }
        if (shot.mount.weapon.def.deploy !== undefined) {
          this.layMine(vehicle, shot);
          continue;
        }
        const smoke = shot.mount.weapon.def.smoke;
        if (smoke !== undefined) {
          this.popSmoke(vehicle, smoke);
          continue;
        }
        const sentry = shot.mount.weapon.def.sentry;
        if (sentry !== undefined) {
          this.placeSentry(vehicle, sentry, shot.mount.weapon.def.name);
          continue;
        }
        const barricade = shot.mount.weapon.def.barricade;
        if (barricade !== undefined) {
          this.placeBarricade(vehicle, barricade);
          continue;
        }
        if (shot.mount.weapon.def.cone !== undefined) {
          this.flame(vehicle, shot, burst ?? 0);
          continue;
        }
        this.world.add(
          new Projectile(shot.origin, shot.heading, shot.mount.weapon.def, vehicle.id, {
            arc: this.arcLaunch(vehicle, shot),
            trigger: shot.mount.hardpoint.trigger,
            ...(burst === undefined ? {} : { burst }),
            ...this.homingTarget(shot),
          }),
        );
      }
      this.emitTelegraphs(vehicle);
    }
    this.stepMines();
    this.burnPatches();
    this.burnVehicles();
    this.thinSmoke();
    this.expireVehicles();
    for (const vehicle of vehicles) {
      vehicle.disabled.step(TICK_SECONDS);
    }
    this.advanceProjectiles();
    for (const impact of this.bodies.newVehicleImpacts()) {
      this.events.emit('VehiclesCollided', impact);
    }
    this.burstFuelTanks();
    if (this.wrecks) {
      this.leaveWrecks();
    }
    this.killingBlows.clear();
    this.noWreck.clear();
    this.world.applyRemovals();
    if (this.bench !== undefined && this.arena !== undefined) {
      this.bench.update(this.benchContext());
    }
    // A game mode opens and shuts doors (props) after this point of the tick: seen here on the next.
    const standing = this.world.ofType(Prop).length;
    const stale = this.navStale || standing !== this.navProps || this.wrecksMoved();
    if (stale && this.arena !== undefined) {
      this.buildNavGrids(this.arena);
      this.navStale = false;
    }
    this.mode?.update(this.modeContext());
    this.ticks++;
  }

  /**
   * Vehicles drive through soldiers (infantry plan) and kill those they catch.
   * With luck he jumps clear in time, and stays down a while after.
   */
  private runOverSoldiers(vehicles: readonly Vehicle[]): void {
    for (const soldier of vehicles) {
      const { infantry } = soldier;
      if (infantry === undefined || soldier.health.depleted) {
        continue;
      }
      infantry.step(TICK_SECONDS);
      const { dive } = infantry.def;
      let charged = false;
      for (const vehicle of vehicles) {
        const meeting = meet(soldier, vehicle, dive.warning);
        if (meeting === undefined) {
          continue;
        }
        if (meeting.kind === 'crushed') {
          this.crush(soldier, vehicle.id);
          break;
        }
        charged = true;
        // Already down, he can't jump again.
        if (!infantry.pinned && infantry.jumps(() => this.rng.chance(dive.chance))) {
          soldier.shove(meeting.way.scale(dive.speed), dive.deceleration);
          infantry.pin(infantry.def.pinSeconds);
        }
      }
      if (!charged) {
        infantry.settle();
      }
    }
  }

  /**
   * A wreck shoved fast onto a soldier (W6) squeezes him against it: past
   * `WRECKS.crush.depth` he is crushed, as under a tank, by whoever shoves it.
   */
  private crushUnderWrecks(vehicles: readonly Vehicle[]): void {
    const { speed, depth } = WRECKS.crush;
    const shoved = this.world.ofType(Prop).filter((prop) => {
      const moved = prop.transform.position.distanceTo(prop.previousTransform.position);
      return prop.movable && moved > speed * TICK_SECONDS;
    });
    for (const wreck of shoved) {
      const box = { length: wreck.size.depth, width: wreck.size.width };
      for (const soldier of vehicles) {
        if (soldier.infantry === undefined || soldier.health.depleted) {
          continue;
        }
        const at = soldier.transform.position;
        const radius = soldier.def.hull.width / 2;
        const gap = closestPointOnHull(box, wreck.transform, at).distanceTo(at);
        if (radius - gap > depth) {
          this.crush(soldier, shoverOf(wreck, vehicles) ?? wreck.id);
        }
      }
    }
  }

  /** `by` (a vehicle, or a wreck it shoved) ran `soldier` over. Like burning, it is no weapon's shot, but the kill counts. */
  private crush(soldier: Vehicle, by: EntityId): void {
    const result = this.damage.resolveSplash(soldier, Number.MAX_VALUE);
    if (result === undefined) {
      return;
    }
    this.reportHit({
      target: soldier.id,
      attacker: by,
      weapon: 'Run over',
      face: result.face,
      damage: result.damage,
      healthLeft: result.healthLeft,
      destroyed: result.destroyed,
      point: soldier.transform.position,
      burning: true,
    });
    if (result.destroyed) {
      this.world.remove(soldier.id); // all but an invincible one (`VehicleDef.invincible`)
    }
  }

  /** Debug actions (walker spike weapon picker, the playtest panel's `TestBench`), first thing in the tick. */
  private applyDebug(actions: readonly SimDebugAction[]): void {
    for (const action of actions) {
      if (action.kind !== 'refit') {
        if (this.bench !== undefined && this.arena !== undefined) {
          this.bench.apply(action, this.benchContext());
        }
        continue;
      }
      const vehicle = this.world.get(action.vehicle);
      if (!(vehicle instanceof Vehicle)) {
        continue;
      }
      // A player's tank in a run keeps what they pick, with their cards' numbers (`Team`).
      const weapon = this.bench?.fitting(action) ?? action.weapon;
      vehicle.refit(action.hardpoint, weapon);
      this.events.emit('VehicleRefitted', {
        vehicle: vehicle.id,
        hardpoint: action.hardpoint,
        weapon: weapon.name,
      });
    }
  }

  private benchContext(): BenchContext {
    return {
      ...this.modeContext(),
      destroy: (vehicle, wreck) => this.destroyOutright(vehicle, wreck),
      coverChanged: () => {
        this.navStale = true;
      },
    };
  }

  /**
   * The playtest panel's kill: all its health off at once, reported as a
   * `Hit` (so it blows up or falls as any kill does), credited to no one.
   */
  private destroyOutright(vehicle: Vehicle, wreck: boolean): void {
    if (this.world.isRemoving(vehicle.id)) {
      return;
    }
    vehicle.health.floor = 0;
    const result = this.damage.resolveSplash(vehicle, Number.MAX_VALUE);
    if (result === undefined) {
      return;
    }
    this.reportHit(
      {
        target: vehicle.id,
        attacker: vehicle.id,
        weapon: 'Test panel',
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point: vehicle.transform.position,
      },
      { force: result.damage, blast: false },
    );
    if (!wreck) {
      this.noWreck.add(vehicle.id);
    }
    this.world.remove(vehicle.id);
  }

  private modeContext(): ModeContext {
    if (this.arena === undefined) {
      throw new Error('A game mode needs an arena');
    }
    return {
      tick: this.ticks,
      world: this.world,
      arena: this.arena,
      events: this.events,
      rng: this.rng,
    };
  }

  snapshot(): SimSnapshot {
    return {
      tick: this.ticks,
      rngState: this.rng.getState(),
      entities: this.world.all().map((entity) => entity.snapshot()),
    };
  }

  /** Frees the physics world (Rapier memory lives outside the JS garbage collector). */
  dispose(): void {
    this.physics.dispose();
  }

  /**
   * How deep (u) any of a vehicle's colliding turret barrels would overlap
   * something with the turret at `heading`; 0 if all are clear. The turret may
   * only turn to headings that don't deepen this (plan D16): turning into a wall
   * stalls, turning away from resting contact is always allowed, and the
   * turret can never ratchet a barrel into something and shove the hull.
   *
   * Walls, cover and hulls are measured by physics. Other barrels are measured
   * here, capsule against capsule, from each vehicle's *current* turret
   * heading: physics still has them where they were before this tick, so two
   * turrets could otherwise swing into each other in the same tick.
   */
  private barrelDepth(vehicle: Vehicle, heading: number): number {
    const ignore = this.bodies.bodyOf(vehicle.id);
    let depth = 0;
    for (const mount of vehicle.mounts) {
      if (mount.hardpoint.on !== 'turret' || !mount.weapon.def.barrel.collides) {
        continue;
      }
      const barrel = vehicle.barrelSegment(mount, heading);
      depth = Math.max(
        depth,
        this.physicsDepth(barrel, ignore),
        this.otherBarrelDepth(vehicle, barrel),
      );
    }
    return depth;
  }

  /**
   * Overlap depth against walls, cover and hulls: the barrel's radius minus the
   * largest radius that fits (halving search, 6 steps ≈ 1.5 mm at r = 0.1).
   * One query when clear; a few more only while touching something.
   */
  private physicsDepth(barrel: Segment, ignore: number | undefined): number {
    const skip = this.bodies.barrelColliderSet;
    if (!this.physics.overlaps(barrel, ignore, skip)) {
      return 0;
    }
    let fits = 0;
    let overlaps = barrel.radius;
    for (let i = 0; i < 6; i++) {
      const middle = (fits + overlaps) / 2;
      if (this.physics.overlaps({ ...barrel, radius: Math.max(0.0005, middle) }, ignore, skip)) {
        overlaps = middle;
      } else {
        fits = middle;
      }
    }
    return barrel.radius - fits;
  }

  /** Deepest overlap with any other vehicle's colliding barrel, at their current headings. */
  private otherBarrelDepth(vehicle: Vehicle, barrel: Segment): number {
    let depth = 0;
    for (const other of this.world.ofType(Vehicle)) {
      if (other === vehicle) {
        continue;
      }
      for (const mount of other.mounts) {
        if (!mount.weapon.def.barrel.collides) {
          continue;
        }
        const theirs = other.barrelSegment(mount);
        // Barrel capsules span from…to with rounded ends, so measure between center lines.
        const ours = capsuleAxis(barrel.from, barrel.to, barrel.radius);
        const their = capsuleAxis(theirs.from, theirs.to, theirs.radius);
        const gap = segmentDistance(ours.from, ours.to, their.from, their.to);
        depth = Math.max(depth, barrel.radius + theirs.radius - gap);
      }
    }
    return depth;
  }

  /**
   * Tick phase 5b (M3-7): for each gun, sweep a barrel-wide circle from its
   * hardpoint frame's origin to the muzzle, ignoring the vehicle's own body. Where it is
   * blocked, shots start at the obstacle and the view retracts the barrel.
   */
  private checkMuzzleClearance(vehicle: Vehicle): void {
    const ignore = this.bodies.bodyOf(vehicle.id);
    for (const mount of vehicle.mounts) {
      const hit = this.physics.castCircle(
        vehicle.mountOrigin(mount),
        vehicle.muzzlePosition(mount),
        mount.weapon.def.barrel.radius,
        ignore,
        this.bodies.soldiers(vehicle.faction),
      );
      mount.setClearance(hit?.fraction ?? 1);
    }
  }

  /** Tick phase 6b (M4-5): windups that started or were cancelled this tick. */
  private emitTelegraphs(vehicle: Vehicle): void {
    for (const mount of vehicle.mounts) {
      const change = mount.weapon.telegraph();
      const hardpoint = mount.hardpoint.id;
      if (change === 'started') {
        this.events.emit('ShotTelegraphed', {
          shooter: vehicle.id,
          hardpoint,
          weapon: mount.weapon.def.name,
          seconds: mount.weapon.windupSeconds,
        });
      } else if (change === 'cancelled') {
        this.events.emit('TelegraphCancelled', { shooter: vehicle.id, hardpoint });
      }
    }
  }

  /**
   * Tick phase 7: every projectile (including those fired this tick, so they
   * leave the muzzle at once) sweeps forward. A hit stops it at the impact
   * point; it is removed the following tick (see `Projectile.step`).
   */
  private advanceProjectiles(): void {
    for (const projectile of this.world.ofType(Projectile)) {
      const result = projectile.step(
        TICK_SECONDS,
        (from, to, radius) => this.sweep(projectile, from, to, radius),
        this.triggerHeld(projectile),
        this.steerPoint(projectile),
      );
      if (result.kind === 'flying') {
        continue;
      }
      if (result.kind === 'touched') {
        // A rolling grenade: a tank sets it off; cover and walls bounce it.
        if (this.bodies.entityOf(result.hit.body) instanceof Vehicle) {
          this.explode(projectile, undefined);
          this.world.remove(projectile.id);
        } else {
          projectile.bounce(result.hit.normal);
        }
        continue;
      }
      if (result.kind === 'detonated') {
        this.explode(projectile, undefined);
        this.world.remove(projectile.id);
        continue;
      }
      if (result.kind === 'hit') {
        // Stays (parked at the impact point) until next tick, so it is drawn reaching the surface.
        const target = this.bodies.entityOf(result.hit.body);
        const part = this.bodies.isBarrel(result.hit.collider) ? 'barrel' : 'body';
        this.events.emit('ProjectileImpact', {
          projectile: projectile.id,
          weapon: projectile.weapon.name,
          look: projectile.weapon.projectile.look,
          target: target?.id,
          part,
          point: result.hit.point,
          normal: result.hit.normal,
        });
        if (target instanceof Vehicle) {
          this.damageVehicle(target, projectile, result.hit, part);
        } else if (target instanceof Prop) {
          this.hitCover(target, projectile, result.hit.point);
        }
        // The struck tank or barricade took the direct hit; its own blast spares it.
        const direct = target instanceof Vehicle || target instanceof Prop ? target.id : undefined;
        this.explode(projectile, direct);
        this.reportBeam(projectile);
        continue;
      }
      if (result.kind === 'expired') {
        this.landFuel(projectile);
        this.explode(projectile, undefined);
        this.reportBeam(projectile);
      }
      this.world.remove(projectile.id);
    }
  }

  /**
   * A projectile's sweep for this tick: the first thing it stops at, with
   * `fraction` along the whole of `from` → `to`. It passes its own shooter
   * and anything it has already pierced (casting again from there, ignoring
   * that body: the cast ignores one body at a time). A piercing shot
   * (`WeaponDef.pierce`, the gauss gun) that meets a tank or crate with a
   * pierce left hits it here (`pierceThrough`) and carries on.
   */
  private sweep(projectile: Projectile, from: Vec2, to: Vec2, radius: number): CastHit | undefined {
    let start = from;
    let ignore = this.bodies.bodyOf(projectile.owner);
    // Soldiers stand close together, so ones already gone through are skipped, not cast from.
    const skip = (body: BodyHandle): boolean => {
      const entity = this.bodies.entityOf(body);
      const passed = entity !== undefined && projectile.hasPassed(entity.id);
      return passed && isSoldier(entity);
    };
    for (let pass = 0; pass < MAX_SWEEP_PASSES; pass++) {
      const hit = this.physics.castCircle(start, to, radius, ignore, skip);
      if (hit === undefined) {
        return undefined;
      }
      const struck = this.bodies.entityOf(hit.body);
      const center = start.lerp(to, hit.fraction);
      if (struck !== undefined && this.goesThrough(projectile, struck)) {
        this.pierceThrough(projectile, struck, hit);
        start = center;
        continue;
      }
      const passes =
        struck !== undefined &&
        (struck.id === projectile.owner ||
          projectile.hasPassed(struck.id) ||
          (projectile.canPierce && this.pierceable(struck)));
      if (!passes) {
        return { ...hit, fraction: fractionAlong(from, to, center) };
      }
      if (struck.id !== projectile.owner && !projectile.hasPassed(struck.id)) {
        this.pierceThrough(projectile, struck, hit);
      }
      start = center;
      ignore = hit.body;
    }
    return undefined;
  }

  /**
   * A continuous weapon's burst number (flamers): the same while it fires on
   * consecutive ticks, a new one when it starts again. Undefined for others.
   */
  private burstOf(vehicle: Vehicle, shot: Shot): number | undefined {
    const def = shot.mount.weapon.def;
    if (def.cone === undefined && def.napalm === undefined && def.beam === undefined) {
      return undefined;
    }
    const key = `${vehicle.id}:${shot.mount.hardpoint.id}`;
    const last = this.bursts.get(key);
    const burst =
      last !== undefined && last.tick === this.ticks - 1 ? last.burst : ++this.burstCount;
    this.bursts.set(key, { burst, tick: this.ticks });
    return burst;
  }

  /**
   * One tick of a flamer's cone (weapons design §10): every other tank whose
   * nearest hull point is in range and inside the cone, and that a thin line
   * from the nozzle reaches (cover blocks it; tanks don't shield each other, as
   * for splash), takes a tick of damage at the side multiplier and is set
   * burning. Crates stop flames (no crate health yet).
   */
  private flame(shooter: Vehicle, shot: Shot, burst: number): void {
    const def = shot.mount.weapon.def;
    if (def.cone === undefined) {
      return;
    }
    const cone = { nozzle: shot.origin, heading: shot.heading, ...def.cone };
    for (const target of this.world.ofType(Vehicle)) {
      if (target.id === shooter.id || target.health.depleted) {
        continue;
      }
      const touch = hullInCone(target.def.hull, target.transform, cone);
      if (touch === undefined || !this.lineReaches(shot.origin, target, touch)) {
        continue;
      }
      const nearest = touch;
      const result = this.damage.resolveSplash(target, def.damage * TICK_SECONDS);
      if (result === undefined) {
        continue;
      }
      this.reportHit({
        target: target.id,
        attacker: shooter.id,
        weapon: def.name,
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point: nearest,
        continuous: true,
        burst,
      });
      if (result.destroyed) {
        this.world.remove(target.id);
      } else if (def.burn !== undefined) {
        target.burning.ignite(def.burn, shooter.id);
      }
    }
  }

  /**
   * How far a cone weapon's flame gets along its line of fire before cover
   * stops it (tanks it passes, as the damage does), at most its range;
   * undefined for other weapons. For the render layer only.
   */
  private flameReach(shooter: Vehicle, shot: Shot): number | undefined {
    const cone = shot.mount.weapon.def.cone;
    if (cone === undefined) {
      return undefined;
    }
    const end = shot.origin.add(Vec2.fromHeading(shot.heading).scale(cone.range));
    let from = shot.origin;
    let ignore = this.bodies.bodyOf(shooter.id);
    for (let pass = 0; pass < MAX_SWEEP_PASSES; pass++) {
      const hit = this.physics.castCircle(from, end, SPLASH_RAY_RADIUS, ignore);
      if (hit === undefined) {
        return cone.range;
      }
      const center = from.lerp(end, hit.fraction);
      if (!(this.bodies.entityOf(hit.body) instanceof Vehicle)) {
        return shot.origin.distanceTo(center);
      }
      from = center;
      ignore = hit.body;
    }
    return cone.range;
  }

  /**
   * A flame projector's droplet came down (walker spike): every tank within
   * `douseRadius` of where it landed, the shooter's own included, takes a tick
   * of the weapon's damage (side multiplier) and is set burning; then the fuel
   * lights a patch there, or keeps the shooter's nearby patch alight.
   */
  private landFuel(projectile: Projectile): void {
    const def = projectile.weapon;
    const napalm = def.napalm;
    if (napalm === undefined) {
      return;
    }
    const point = projectile.transform.position;
    for (const target of this.world.ofType(Vehicle)) {
      if (target.health.depleted) {
        continue;
      }
      const nearest = closestPointOnHull(target.def.hull, target.transform, point);
      if (nearest.distanceTo(point) > napalm.douseRadius) {
        continue;
      }
      const result = this.damage.resolveSplash(target, def.damage * TICK_SECONDS);
      if (result === undefined) {
        continue;
      }
      this.reportHit({
        target: target.id,
        attacker: projectile.owner,
        weapon: def.name,
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point: nearest,
        continuous: true,
        ...(projectile.burst === undefined ? {} : { burst: projectile.burst }),
      });
      if (result.destroyed) {
        this.world.remove(target.id);
      } else if (def.burn !== undefined) {
        target.burning.ignite(def.burn, projectile.owner);
      }
    }
    this.lightPatch(projectile, point, napalm);
  }

  /**
   * Fuel landed at `point`: the shooter's patch within `mergeRadius` burns its
   * full time again, or a new one is lit; past `maxPatches` the oldest goes out.
   */
  private lightPatch(
    projectile: Projectile,
    point: Vec2,
    napalm: NonNullable<WeaponDef['napalm']>,
  ): void {
    const alight = this.firePatches();
    const near = alight.find(
      ({ hazard }) =>
        hazard.owner === projectile.owner &&
        hazard.transform.position.distanceTo(point) <= napalm.mergeRadius,
    );
    if (near !== undefined) {
      near.fire.refresh();
      return;
    }
    // Oldest first: the world keeps entities in the order they were added.
    for (const { hazard, fire } of alight.slice(
      0,
      Math.max(0, alight.length + 1 - napalm.maxPatches),
    )) {
      fire.extinguish();
      this.world.remove(hazard.id);
    }
    this.world.add(
      new Hazard(point, projectile.owner, new FirePatch(napalm.patch, projectile.weapon.burn)),
    );
    this.leapFromFire({ center: point, radius: napalm.patch.radius });
  }

  /** Soldiers who see ground beside them go up throw themselves clear of it. */
  private leapFromFire(lit: Fire): void {
    for (const soldier of this.world.ofType(Vehicle)) {
      const { infantry } = soldier;
      if (infantry === undefined || soldier.health.depleted || infantry.pinned) {
        continue;
      }
      const { speed, deceleration, fromFire } = infantry.def.dive;
      const gap = soldier.transform.position.distanceTo(lit.center) - lit.radius;
      const fires = [...this.worldQueries.fires(), lit];
      const way =
        gap > fromFire.notice ? undefined : wayOut(this.worldQueries, soldier, undefined, fires);
      if (way !== undefined) {
        soldier.shove(way.scale(speed), deceleration);
        infantry.pin(fromFire.seconds);
      }
    }
  }

  /** The fire patches still burning, oldest first. */
  private firePatches(): { readonly hazard: Hazard; readonly fire: FirePatch }[] {
    const patches: { hazard: Hazard; fire: FirePatch }[] = [];
    for (const hazard of this.world.ofType(Hazard)) {
      const fire = hazard.fire;
      if (fire?.alight === true) {
        patches.push({ hazard, fire });
      }
    }
    return patches;
  }

  /**
   * Fire patches (walker spike): a tank whose hull touches any takes one
   * patch's damage this tick (several never stack), credited to whoever laid
   * it (its own crew too), and is set burning. Mines under a patch are
   * tripped. Then each patch burns down, and goes once it is out.
   */
  private burnPatches(): void {
    const patches = this.firePatches();
    if (patches.length === 0) {
      return;
    }
    for (const target of this.world.ofType(Vehicle)) {
      if (target.health.depleted) {
        continue;
      }
      const under = patches.find((patch) => this.onPatch(target, patch));
      if (under === undefined) {
        continue;
      }
      const result = this.damage.resolveSplash(target, under.fire.def.perSecond * TICK_SECONDS);
      if (result === undefined) {
        continue;
      }
      this.reportHit({
        target: target.id,
        attacker: under.hazard.owner,
        weapon: 'Napalm',
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point: under.hazard.transform.position,
        continuous: true,
        burning: true,
      });
      if (result.destroyed) {
        this.world.remove(target.id);
      } else if (under.fire.burn !== undefined) {
        target.burning.ignite(under.fire.burn, under.hazard.owner);
      }
    }
    this.igniteMines(patches);
    for (const { hazard, fire } of patches) {
      if (fire.step(TICK_SECONDS)) {
        this.world.remove(hazard.id);
      }
    }
  }

  /** Burning napalm touching a mine trips it (Brendan): it goes off next tick, like one a blast reached. */
  private igniteMines(
    patches: readonly { readonly hazard: Hazard; readonly fire: FirePatch }[],
  ): void {
    for (const hazard of this.world.ofType(Hazard)) {
      const mine = hazard.mine;
      if (mine === undefined || this.world.isRemoving(hazard.id)) {
        continue;
      }
      const at = hazard.transform.position;
      if (
        patches.some(
          ({ hazard: patch, fire }) => patch.transform.position.distanceTo(at) <= fire.def.radius,
        )
      ) {
        mine.trip();
      }
    }
  }

  /** Whether any of `vehicle`'s hull lies within `patch`'s radius. */
  private onPatch(
    vehicle: Vehicle,
    patch: { readonly hazard: Hazard; readonly fire: FirePatch },
  ): boolean {
    const center = patch.hazard.transform.position;
    const nearest = closestPointOnHull(vehicle.def.hull, vehicle.transform, center);
    return nearest.distanceTo(center) <= patch.fire.def.radius;
  }

  /** Afterburn: every burning tank the flames have moved off takes its tick of fire. */
  private burnVehicles(): void {
    for (const target of this.world.ofType(Vehicle)) {
      const burn = target.burning.step(TICK_SECONDS);
      if (burn === undefined) {
        continue;
      }
      const result = this.damage.resolveSplash(target, burn.amount);
      if (result === undefined) {
        continue;
      }
      this.reportHit({
        target: target.id,
        attacker: burn.attacker,
        weapon: 'Burning',
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point: target.transform.position,
        continuous: true,
        burning: true,
      });
      if (result.destroyed) {
        this.world.remove(target.id);
      }
    }
  }

  /** A hitscan shot has ended (stopped, or at full range): report its line for the beam effect. */
  private reportBeam(projectile: Projectile): void {
    if (projectile.weapon.projectile.hitscan !== true) {
      return;
    }
    this.events.emit('BeamFired', {
      shooter: projectile.owner,
      weapon: projectile.weapon.name,
      from: projectile.origin,
      to: projectile.transform.position,
    });
  }

  /** A shell meeting a soldier (`WeaponDef.throughInfantry`). */
  private goesThrough(projectile: Projectile, struck: Entity): boolean {
    return projectile.weapon.throughInfantry === true && isSoldier(struck);
  }

  /** Tanks and crates can be pierced; pillars (and walls, which aren't entities) stop every shot. */
  private pierceable(entity: Entity): boolean {
    return entity instanceof Vehicle || (entity instanceof Prop && entity.destructible);
  }

  /**
   * A piercing shot passes through `target`: it reports the impact and damages a
   * tank (a barrel hit counts as the tank; a crate stays standing), then carries
   * on weaker.
   */
  private pierceThrough(projectile: Projectile, target: Entity, hit: CastHit): void {
    const part = this.bodies.isBarrel(hit.collider) ? 'barrel' : 'body';
    this.events.emit('ProjectileImpact', {
      projectile: projectile.id,
      weapon: projectile.weapon.name,
      look: projectile.weapon.projectile.look,
      target: target.id,
      part,
      point: hit.point,
      normal: hit.normal,
    });
    if (target instanceof Vehicle) {
      this.damageVehicle(target, projectile, hit, part);
    }
    if (this.goesThrough(projectile, target)) {
      projectile.passThrough(target.id);
    } else {
      projectile.pierce(target.id);
    }
  }

  /**
   * Where a lobbed shot comes down (launchers, weapons design §10): toward the
   * shooter's aim point along the shot, within the weapon's range, inside the
   * walls, and off the top of any cover it would land on. Undefined for shots
   * that aren't lobbed.
   */
  private arcLaunch(vehicle: Vehicle, shot: Shot): ArcLaunch | undefined {
    return this.planLob(shot.mount, shot.origin, shot.heading, vehicle.command.aimPoint, true);
  }

  /**
   * Where a lobbed shot from `mount` fired now would come down, by the same
   * rules as a real one but without its random scatter (P6b): the pad's aim
   * line draws this, so the arc matches the flight. Reads state only; draws
   * nothing from the `Rng`. Undefined for weapons that aren't lobbed.
   */
  lobPreview(
    vehicle: Vehicle,
    mount: WeaponMount,
    aimPoint: Vec2 | undefined,
  ): LobPreview | undefined {
    const arc = mount.weapon.def.projectile.arc;
    const origin = vehicle.launchPoint(mount);
    const plan = this.planLob(mount, origin, vehicle.launchFacing(mount), aimPoint, false);
    if (arc === undefined || plan === undefined) {
      return undefined;
    }
    const shape = {
      launchHeight: arc.launchHeight,
      landHeight: mount.weapon.def.projectile.radius,
      apex: plan.apex,
    };
    return { origin, landing: plan.landing, shape };
  }

  /** `SimQueries.lobLanding`: thrown straight at `aimPoint` from where it would leave. */
  private lobLandingFor(shooter: EntityId, slot: WeaponSlot, aimPoint: Vec2): Vec2 | undefined {
    const vehicle = this.world.get(shooter);
    if (!(vehicle instanceof Vehicle)) {
      return undefined;
    }
    const mount = vehicle.mounts.find((candidate) => candidate.hardpoint.trigger === slot);
    if (mount === undefined) {
      return undefined;
    }
    const origin = vehicle.launchPoint(mount);
    const heading = aimPoint.sub(origin).heading();
    return this.planLob(mount, origin, heading, aimPoint, false)?.landing;
  }

  /** A lobbed shot's landing and flight (`arcLaunch`); `scatter` draws its random spread from the `Rng`. */
  private planLob(
    mount: WeaponMount,
    origin: Vec2,
    heading: number,
    aimPoint: Vec2 | undefined,
    scatter: boolean,
  ): ArcLaunch | undefined {
    const def = mount.weapon.def;
    const arc = def.projectile.arc;
    if (arc === undefined) {
      return undefined;
    }
    const margin = def.projectile.radius + LANDING_CLEARANCE;
    let landing = lobLanding(origin, heading, aimPoint, arc.minRange, arc.maxRange);
    const range = landing.distanceTo(origin);
    const reach =
      arc.maxRange > arc.minRange ? (range - arc.minRange) / (arc.maxRange - arc.minRange) : 0;
    if (scatter && arc.scatterAtMax !== undefined) {
      // Uniform over a disc that grows with range (no draw for weapons without scatter).
      const radius = arc.scatterAtMax * (range / arc.maxRange) * Math.sqrt(this.rng.next());
      landing = landing.add(Vec2.fromHeading(this.rng.range(-Math.PI, Math.PI)).scale(radius));
    }
    if (this.arena !== undefined) {
      landing = insideFloor(landing, this.arena.halfWidth, this.arena.halfDepth, margin);
    }
    const flightTime =
      arc.flightTime + ((arc.flightTimeAtMax ?? arc.flightTime) - arc.flightTime) * reach;
    const apex = lobApex(arc, range);
    const cover = this.world.ofType(Prop).map((prop) => ({
      center: prop.transform.position,
      heading: prop.transform.heading,
      ...prop.size,
      height: PROP_HEIGHT[prop.kind],
    }));
    const { innerWalls = [], wall } = this.arena?.def ?? {};
    const walls = innerWalls.map((box) => ({ ...box, heading: 0, height: wall?.height ?? 0 }));
    const shape = {
      launchHeight: arc.launchHeight,
      landHeight: def.projectile.radius,
      apex,
    };
    // Over cover its arc clears; down at the near face of the first it can't (or would land in).
    const blocked = firstBlockingBox(origin, landing, [...cover, ...walls], shape, margin);
    const trigger = mount.hardpoint.trigger;
    if (blocked === undefined) {
      return { landing, trigger, flightTime, apex };
    }
    return {
      landing: origin.lerp(landing, blocked.fraction),
      trigger,
      flightTime: flightTime * blocked.fraction,
      apex,
      rebound: blocked.normal,
    };
  }

  /**
   * A beam weapon's line this tick (walker spike, the laser): a thin cast from
   * the muzzle along the shot until the first thing
   * it meets (cover, a tank's hull or barrel; the shooter's own body is
   * ignored). Undefined for other weapons.
   */
  private castBeam(vehicle: Vehicle, shot: Shot): BeamShot | undefined {
    const def = shot.mount.weapon.def;
    if (def.beam === undefined) {
      return undefined;
    }
    const end = shot.origin.add(Vec2.fromHeading(shot.heading).scale(def.beam.range));
    const hit = this.physics.castCircle(
      shot.origin,
      end,
      BEAM_RADIUS,
      this.bodies.bodyOf(vehicle.id),
    );
    const struck = hit === undefined ? undefined : this.bodies.entityOf(hit.body);
    const target = struck instanceof Vehicle && !struck.health.depleted ? struck : undefined;
    return {
      reach: hit === undefined ? def.beam.range : shot.origin.distanceTo(hit.point),
      ...(hit === undefined ? {} : { hit }),
      ...(target === undefined ? {} : { target }),
    };
  }

  /**
   * A beam on a tank: a tick of its `damage` per second, weakened by how far
   * the beam has come (`beamIntensity`), at the struck face's multiplier or
   * the barrel's, as a continuous `Hit` of this burst. Cover just stops it.
   */
  private burnWithBeam(shooter: Vehicle, shot: Shot, beam: BeamShot, burst: number): void {
    const def = shot.mount.weapon.def;
    const { hit, target } = beam;
    if (def.beam !== undefined && hit !== undefined && target === undefined) {
      const struck = this.bodies.entityOf(hit.body);
      if (struck instanceof Prop && struck.health !== undefined) {
        const amount = def.damage * TICK_SECONDS * beamIntensity(def.beam, beam.reach);
        this.damageBarricade(struck, amount, shooter.id, def.name, hit.point, true);
      }
      return;
    }
    if (def.beam === undefined || hit === undefined || target === undefined) {
      return;
    }
    const part = this.bodies.isBarrel(hit.collider) ? 'barrel' : 'body';
    const result = this.damage.resolve({
      target,
      weapon: def,
      shotHeading: shot.heading,
      normal: hit.normal,
      part,
      scale: TICK_SECONDS * beamIntensity(def.beam, beam.reach),
    });
    if (result === undefined) {
      return;
    }
    this.reportHit({
      target: target.id,
      attacker: shooter.id,
      weapon: def.name,
      face: result.face,
      damage: result.damage,
      healthLeft: result.healthLeft,
      destroyed: result.destroyed,
      point: hit.point,
      continuous: true,
      burst,
    });
    if (result.destroyed) {
      this.world.remove(target.id);
    }
  }

  /** A swarm rocket's target: the next the launcher painted, in turn (none: it flies straight). */
  private homingTarget(shot: Shot): { target?: EntityId } {
    const target = shot.mount.painter?.nextTarget();
    return target === undefined ? {} : { target };
  }

  /**
   * Swarm launchers paint (walker spike): while a launcher's trigger is held
   * with rounds loaded, every enemy tank with any of its hull in the paint
   * cone along the turret's aim, that a thin line from the turret pivot
   * reaches (cover blocks; other tanks don't), counts toward being painted.
   */
  private paintTargets(vehicle: Vehicle): void {
    for (const mount of vehicle.mounts) {
      const { painter } = mount;
      const paint = mount.weapon.def.paint;
      if (painter === undefined || paint === undefined) {
        continue;
      }
      const held =
        !vehicle.disabled.active && triggerHeld(vehicle.command, mount.hardpoint.trigger);
      const rack = mount.weapon.describe().find((status) => status.kind === 'volley');
      const loaded = rack?.kind === 'volley' && rack.phase !== 'firing' && rack.loaded > 0;
      const painting = held && loaded;
      const seen = painting ? this.inPaintCone(vehicle, mount) : [];
      if (painter.update(TICK_SECONDS, painting, seen)) {
        // Let go: the whole rack shared between the painted targets, or one unguided salvo.
        mount.weapon.planVolley(painter.volleyTargets > 0);
      }
    }
  }

  /** Enemies of `vehicle` in `mount`'s paint cone and in sight from its turret pivot. */
  private inPaintCone(vehicle: Vehicle, mount: WeaponMount): EntityId[] {
    const paint = mount.weapon.def.paint;
    if (paint === undefined) {
      return [];
    }
    const from = vehicle.mountOrigin(mount);
    const cone = { nozzle: from, heading: vehicle.mountFacing(mount), ...paint };
    const seen: EntityId[] = [];
    for (const target of this.world.ofType(Vehicle)) {
      if (target.faction === vehicle.faction || target.health.depleted) {
        continue;
      }
      const touch = hullInCone(target.def.hull, target.transform, cone);
      if (touch !== undefined && this.lineReaches(from, target, touch)) {
        seen.push(target.id);
      }
    }
    return seen;
  }

  /**
   * Where a steered rocket turns toward this tick: its shooter's aim point (a
   * guided rocket) or its target's position (a homing one); undefined once
   * that vehicle is gone, so it flies straight.
   */
  private steerPoint(projectile: Projectile): Vec2 | undefined {
    const by = projectile.steersBy;
    if (by === undefined) {
      return undefined;
    }
    const id = by === 'aim' ? projectile.owner : projectile.target;
    const vehicle = id === undefined ? undefined : this.world.get(id);
    if (!(vehicle instanceof Vehicle) || vehicle.health.depleted) {
      return undefined;
    }
    return by === 'aim' ? vehicle.command.aimPoint : vehicle.transform.position;
  }

  /** Whether the trigger that fired `projectile` is still held (a grenade's fuse and a guided rocket follow it); false once its shooter is gone. */
  private triggerHeld(projectile: Projectile): boolean {
    const trigger = projectile.trigger;
    const shooter = this.world.get(projectile.owner);
    if (trigger === undefined || !(shooter instanceof Vehicle)) {
      return false;
    }
    return triggerHeld(shooter.command, trigger);
  }

  /**
   * Tick phase 7b (M3-4): a hit deals armor-scaled damage (a hull face by the
   * armor rule, or the barrel multiplier: M4-5); at 0 health the vehicle is
   * removed at the end of the tick. A vehicle already destroyed this tick takes
   * no more hits.
   */
  private damageVehicle(
    target: Vehicle,
    projectile: Projectile,
    hit: { readonly point: Vec2; readonly normal: Vec2 },
    part: 'body' | 'barrel',
  ): void {
    const { point } = hit;
    const result = this.damage.resolve({
      target,
      weapon: projectile.weapon,
      shotHeading: projectile.transform.heading,
      normal: hit.normal,
      part,
      scale: projectile.damageScale,
    });
    if (result === undefined) {
      return;
    }
    this.reportHit(
      {
        target: target.id,
        attacker: projectile.owner,
        weapon: projectile.weapon.name,
        face: result.face,
        damage: result.damage,
        healthLeft: result.healthLeft,
        destroyed: result.destroyed,
        point,
        projectile: projectile.id,
      },
      { force: result.force, blast: projectile.weapon.splash !== undefined },
    );
    if (result.destroyed) {
      this.world.remove(target.id);
      return;
    }
    const { knockback } = projectile.weapon;
    if (knockback !== undefined) {
      const push = Vec2.fromHeading(projectile.transform.heading).scale(
        knockback.impulse / target.def.mass,
      );
      target.shove(push, knockback.deceleration);
    }
  }

  /**
   * A splash weapon's shot goes off (walker spike): its blast, sparing the
   * shooter and `direct`, the vehicle the shot itself just hit.
   */
  private explode(projectile: Projectile, direct: EntityId | undefined): void {
    this.empBurst(projectile);
    const { splash } = projectile.weapon;
    if (splash === undefined) {
      return;
    }
    const spared = direct === undefined ? [projectile.owner] : [projectile.owner, direct];
    this.blast({
      point: projectile.transform.position,
      splash,
      weapon: projectile.weapon.name,
      attacker: projectile.owner,
      spared,
      projectile: projectile.id,
    });
  }

  /**
   * A blast (walker spike): every vehicle within the radius, but the `spared`,
   * takes falloff damage, measured to the nearest point of its hull, if a thin
   * line from the blast reaches it (cover blocks splash). Barricades in reach
   * take it too, measured to their nearest point (Brendan). Mines within the
   * radius are tripped and go off next tick, so they chain (Brendan).
   */
  private blast(blast: {
    readonly point: Vec2;
    readonly splash: NonNullable<WeaponDef['splash']>;
    readonly weapon: string;
    readonly attacker: EntityId;
    readonly spared: readonly EntityId[];
    readonly projectile?: EntityId;
    /** Fuel going up: no weapon's shot, and it sets what it reaches alight. */
    readonly burn?: WeaponDef['burn'];
  }): void {
    const { point, splash, weapon, attacker, spared, projectile, burn } = blast;
    this.events.emit('Explosion', { point, radius: splash.radius, weapon, attacker });
    for (const target of this.world.ofType(Vehicle)) {
      if (spared.includes(target.id)) {
        continue;
      }
      const nearest = closestPointOnHull(target.def.hull, target.transform, point);
      const amount = splashDamage(splash, nearest.distanceTo(point));
      if (target.infantry !== undefined) {
        const { pinSeconds, margin } = target.infantry.def.nearMiss;
        if (nearest.distanceTo(point) <= splash.radius + margin) {
          target.infantry.pin(pinSeconds);
        }
      }
      if (amount <= 0 || !this.blastReaches(point, target)) {
        continue;
      }
      const result = this.damage.resolveSplash(target, amount);
      if (result === undefined) {
        continue;
      }
      this.reportHit(
        {
          target: target.id,
          attacker,
          weapon,
          face: result.face,
          damage: result.damage,
          healthLeft: result.healthLeft,
          destroyed: result.destroyed,
          point: nearest,
          ...(projectile === undefined ? {} : { projectile }),
          splash: true,
          ...(burn === undefined ? {} : { burning: true }),
        },
        { force: result.force },
      );
      if (result.destroyed) {
        this.world.remove(target.id);
      } else if (burn !== undefined) {
        target.burning.ignite(burn, attacker);
      }
    }
    for (const prop of this.world.ofType(Prop)) {
      if (prop.health === undefined || spared.includes(prop.id)) {
        continue;
      }
      const box = { length: prop.size.depth, width: prop.size.width };
      const nearest = closestPointOnHull(box, prop.transform, point);
      const amount = splashDamage(splash, nearest.distanceTo(point));
      if (amount > 0 && this.lineReaches(point, prop, nearest)) {
        this.damageBarricade(prop, amount, attacker, weapon, nearest);
      }
    }
    for (const hazard of this.world.ofType(Hazard)) {
      const near = hazard.transform.position.distanceTo(point) <= splash.radius;
      if (hazard.mine !== undefined && near && !this.world.isRemoving(hazard.id)) {
        hazard.mine.trip();
      }
    }
  }

  /**
   * Every hit is announced here, so a soldier carrying fuel goes up however he
   * fell, and the killing blow is kept for the wreck (`blow`: its force and
   * whether it exploded, when the hit's own numbers don't say).
   */
  private reportHit(hit: SimEvents['Hit'], blow?: Partial<WreckDeath>): void {
    this.events.emit('Hit', hit);
    if (hit.destroyed) {
      this.killingBlows.set(hit.target, {
        force: blow?.force ?? hit.damage,
        blast: blow?.blast ?? hit.splash === true,
        point: hit.point,
      });
    }
    const target = hit.destroyed ? this.world.get(hit.target) : undefined;
    if (target instanceof Vehicle && target.infantry?.def.fuel !== undefined) {
      this.fuelFires.push({ carrier: target, attacker: hit.attacker });
    }
  }

  /** Blasts from this tick's fallen fuel carriers; one may set off the next. */
  private burstFuelTanks(): void {
    for (let fire = this.fuelFires.shift(); fire !== undefined; fire = this.fuelFires.shift()) {
      const { carrier, attacker } = fire;
      const fuel = carrier.infantry?.def.fuel;
      if (fuel !== undefined) {
        this.blast({
          point: carrier.transform.position,
          splash: fuel.splash,
          burn: fuel.burn,
          weapon: 'Fuel tank',
          attacker,
          spared: [carrier.id],
        });
      }
    }
  }

  /**
   * Wrecks plan W1: each tank or Humvee destroyed this tick leaves a wreck on
   * its footprint, after every blast of the tick (so the shot that killed it
   * can't wear its wreck too). Cover like a crate, worn down like a barricade;
   * past `WRECKS.most` the oldest burns out.
   */
  private leaveWrecks(): void {
    for (const vehicle of this.world.ofType(Vehicle)) {
      const { def } = vehicle;
      if (
        def.leavesWreck !== true ||
        this.noWreck.has(vehicle.id) ||
        !vehicle.health.depleted ||
        !this.world.isRemoving(vehicle.id)
      ) {
        continue;
      }
      const { position, heading } = vehicle.transform;
      const death = this.killingBlows.get(vehicle.id) ?? {
        force: 0,
        blast: false,
        point: position,
      };
      const wreck = this.world.add(
        new Prop(
          { position, heading },
          'wreck',
          { width: def.hull.width, depth: def.hull.length },
          false,
          {
            health: new Health(Math.max(1, Math.round(def.health * WRECKS.healthShare))),
            wreck: {
              vehicle: vehicle.id,
              def,
              faction: vehicle.faction,
              turret: vehicle.turret.heading,
              death,
              speed: vehicle.linearVelocity.dot(Vec2.fromHeading(heading)),
            },
          },
        ),
      );
      this.navStale = true;
      this.events.emit('WreckLeft', {
        wreck: wreck.id,
        vehicle: vehicle.id,
        point: position,
        heading,
        death,
      });
    }
    const standing = standingWrecks(this.world);
    for (const oldest of standing.slice(0, Math.max(0, standing.length - WRECKS.most))) {
      burnOutWreck(this.world, this.events, oldest);
    }
  }

  /**
   * An EMP shot goes off where it is (walker spike, Brendan): tanks of other
   * sides with any of their hull within the radius are disabled (cover doesn't
   * shield them), and mines within it are knocked out for as long.
   */
  private empBurst(projectile: Projectile): void {
    const emp = projectile.weapon.emp;
    if (emp === undefined) {
      return;
    }
    const point = projectile.transform.position;
    const shooter = this.world.get(projectile.owner);
    const side = shooter instanceof Vehicle ? shooter.faction : undefined;
    const struck: EntityId[] = [];
    const disabled: EntityId[] = [];
    for (const target of this.world.ofType(Vehicle)) {
      // Soldiers have no electronics to knock out.
      if (target.id === projectile.owner || target.infantry !== undefined) {
        continue;
      }
      // Your side's tanks are spared; sentries, like mines, are knocked out whoever's they are (Brendan).
      if (target.faction === side && !(target.controller instanceof SentryController)) {
        continue;
      }
      const nearest = closestPointOnHull(target.def.hull, target.transform, point);
      if (nearest.distanceTo(point) <= emp.radius) {
        target.disabled.apply(emp.seconds, emp.speedFactor);
        struck.push(target.id);
        disabled.push(target.id);
      }
    }
    for (const hazard of this.world.ofType(Hazard)) {
      if (hazard.mine !== undefined && hazard.transform.position.distanceTo(point) <= emp.radius) {
        hazard.mine.disable(emp.seconds);
        struck.push(hazard.id);
      }
    }
    this.events.emit('EmpBurst', {
      point,
      radius: emp.radius,
      attacker: projectile.owner,
      struck,
    });
    for (const vehicle of disabled) {
      this.events.emit('VehicleDisabled', { vehicle, seconds: emp.seconds });
    }
  }

  /**
   * A smoke launcher fired (walker spike; Brendan: it pops round your own
   * tank): a smoke screen centered `ahead` u along the turret, so it covers the
   * tank and the side it faces.
   */
  private popSmoke(vehicle: Vehicle, def: SmokeDef): void {
    const center = vehicle
      .turretPivot()
      .add(Vec2.fromHeading(vehicle.turret.heading).scale(def.ahead));
    this.world.add(new Hazard(center, vehicle.id, new Smoke(def)));
    this.events.emit('SmokePopped', { point: center, radius: def.radius, owner: vehicle.id });
  }

  /**
   * A sentry deployer fired (walker spike): a sentry on the vehicle's side,
   * just behind its hull (`sentrySpot`), facing where its turret faces. One
   * each: the owner's older sentry shuts down. `roomToDeploy` has already made
   * sure there's room this tick.
   */
  private placeSentry(vehicle: Vehicle, deploy: SentryDeployDef, deployerName: string): void {
    const spot = sentrySpot(vehicle, deploy, this.worldQueries);
    if (spot === undefined) {
      return;
    }
    for (const old of this.world.ofType(Vehicle)) {
      const controller = old.controller;
      if (
        controller instanceof SentryController &&
        controller.owner === vehicle.id &&
        !this.world.isRemoving(old.id)
      ) {
        this.expire(old);
      }
    }
    const sentry = this.world.add(
      createVehicle(deploy.vehicle, {
        transform: { position: spot, heading: vehicle.turret.heading },
        faction: vehicle.faction,
        controller: new SentryController(vehicle.id, deploy.ai),
      }),
    );
    this.events.emit('SentryDeployed', {
      sentry: sentry.id,
      owner: vehicle.id,
      point: spot,
      weapon: deployerName,
    });
  }

  /**
   * Whether a deployer may fire now: anything but a sentry deployer may; a
   * sentry deployer only with room behind the tank. Refused, the press is
   * aborted (Brendan): `DeployBlocked` once, nothing spent, and it stays
   * refused until the trigger is let go, so it never goes off later by itself.
   */
  private roomToDeploy(vehicle: Vehicle, mount: WeaponMount): boolean {
    const { sentry, barricade } = mount.weapon.def;
    if (sentry === undefined && barricade === undefined) {
      return true;
    }
    const key = `${vehicle.id}:${mount.hardpoint.id}`;
    if (this.blockedPresses.has(key)) {
      return false;
    }
    const spot =
      sentry !== undefined
        ? sentrySpot(vehicle, sentry, this.worldQueries)
        : barricade !== undefined
          ? this.barricadeSpotOf(vehicle, barricade)
          : undefined;
    if (spot !== undefined) {
      return true;
    }
    this.blockedPresses.add(key);
    this.events.emit('DeployBlocked', { vehicle: vehicle.id, weapon: mount.weapon.def.name });
    return false;
  }

  /**
   * A barricade deployer fired (walker spike): a barricade ahead of the tank,
   * square to its aim (`barricadeSpot`). One each: the owner's older one is
   * taken down (`BarricadeLowered`). `roomToDeploy` has already made sure
   * there's room this tick. The nav grid is rebuilt after removals, so tanks
   * path round it from the next tick.
   */
  private placeBarricade(vehicle: Vehicle, deploy: BarricadeDeployDef): void {
    const spot = this.barricadeSpotOf(vehicle, deploy);
    if (spot === undefined) {
      return;
    }
    const old = this.barricadeOf(vehicle.id);
    if (old !== undefined) {
      this.events.emit('BarricadeLowered', { barricade: old.id, point: old.transform.position });
      this.world.remove(old.id);
    }
    const barricade = this.world.add(
      new Prop(spot, 'barricade', { width: deploy.width, depth: deploy.depth }, false, {
        health: new Health(deploy.health),
        owner: vehicle.id,
      }),
    );
    this.navStale = true;
    this.events.emit('BarricadeDeployed', {
      barricade: barricade.id,
      owner: vehicle.id,
      point: spot.position,
      heading: spot.heading,
    });
  }

  /**
   * Where `vehicle`'s barricade would stand now, if there's room: past its
   * hull and its longest barrel, measured from the turret pivot. The tank and
   * its own old barricade (about to be taken down) don't count as in the way.
   */
  private barricadeSpotOf(vehicle: Vehicle, deploy: BarricadeDeployDef): Transform | undefined {
    const pivot = vehicle.turretPivot();
    const { hull, turret } = vehicle.def;
    const corner =
      hull.shape === 'circle' ? hull.width / 2 : Math.hypot(hull.length, hull.width) / 2;
    let reach = Math.abs(turret.pivotForward) + corner;
    for (const mount of vehicle.mounts) {
      reach = Math.max(reach, vehicle.muzzlePosition(mount).distanceTo(pivot));
    }
    const old = this.barricadeOf(vehicle.id);
    const blocked = (from: Vec2, to: Vec2, radius: number): boolean => {
      const hit = this.physics.castCircle(from, to, radius, this.bodies.bodyOf(vehicle.id));
      if (hit === undefined || old === undefined || this.bodies.entityOf(hit.body) !== old) {
        return hit !== undefined;
      }
      // The old barricade goes when the new one stands: look past it.
      return (
        this.physics.castCircle(hit.point, to, radius, this.bodies.bodyOf(old.id)) !== undefined
      );
    };
    return barricadeSpot({ pivot, heading: vehicle.turret.heading, reach }, deploy, blocked);
  }

  /** `owner`'s standing barricade, if any. */
  private barricadeOf(owner: EntityId): Prop | undefined {
    return this.world
      .ofType(Prop)
      .find(
        (prop) =>
          prop.kind === 'barricade' && prop.owner === owner && !this.world.isRemoving(prop.id),
      );
  }

  /**
   * A shot on a barricade (walker spike): its damage comes straight off the
   * barricade's health, whatever the weapon (no armor faces; Brendan: any shot
   * wears it down). At 0 it goes at the end of the tick and the nav grid
   * reopens. Blasts reach it too (Brendan); flames and napalm don't (T-155).
   */
  private damageBarricade(
    prop: Prop,
    amount: number,
    attacker: EntityId,
    weapon: string,
    point: Vec2,
    continuous = false,
  ): void {
    const health = prop.health;
    if (health === undefined || health.depleted || this.world.isRemoving(prop.id)) {
      return;
    }
    const damage = health.damage(amount);
    this.events.emit('BarricadeHit', {
      barricade: prop.id,
      attacker,
      weapon,
      damage,
      healthLeft: health.current,
      destroyed: health.depleted,
      point,
      ...(continuous ? { continuous } : {}),
    });
    if (health.depleted) {
      this.world.remove(prop.id);
      this.navStale = true;
    }
  }

  /** A refused press ends when its trigger is released. */
  private releaseBlockedPresses(vehicle: Vehicle): void {
    for (const mount of vehicle.mounts) {
      const key = `${vehicle.id}:${mount.hardpoint.id}`;
      if (this.blockedPresses.has(key) && !triggerHeld(vehicle.command, mount.hardpoint.trigger)) {
        this.blockedPresses.delete(key);
      }
    }
  }

  /** Vehicles with a lifetime (sentries) age; one whose time is up shuts down. */
  private expireVehicles(): void {
    for (const vehicle of this.world.ofType(Vehicle)) {
      if (vehicle.lifetime.step(TICK_SECONDS) && !this.world.isRemoving(vehicle.id)) {
        this.expire(vehicle);
      }
    }
  }

  private expire(vehicle: Vehicle): void {
    this.world.remove(vehicle.id);
    this.events.emit('VehicleExpired', {
      vehicle: vehicle.id,
      point: vehicle.transform.position,
    });
  }

  /** Smoke screens age and thin; one that has cleared is removed. */
  private thinSmoke(): void {
    for (const hazard of this.world.ofType(Hazard)) {
      if (hazard.smoke?.step(TICK_SECONDS) === true) {
        this.world.remove(hazard.id);
      }
    }
  }

  /**
   * A mine layer fired (walker spike): a mine at the clear muzzle point, armed
   * after its delay. Past the weapon's `maxOnField`, the layer's oldest mine
   * fizzles (removed quietly; Brendan).
   */
  private layMine(vehicle: Vehicle, shot: Shot): void {
    const deploy = shot.mount.weapon.def.deploy;
    if (deploy === undefined) {
      return;
    }
    const { splash, name } = shot.mount.weapon.def;
    if (splash === undefined) {
      throw new RangeError(`Mine layer "${name}" has no splash for its mines' blast`);
    }
    const own = this.world
      .ofType(Hazard)
      .filter(
        (hazard) =>
          hazard.mine !== undefined &&
          hazard.owner === vehicle.id &&
          !this.world.isRemoving(hazard.id),
      );
    for (const old of own.slice(0, Math.max(0, own.length + 1 - deploy.maxOnField))) {
      this.world.remove(old.id);
    }
    const mine = new Mine(deploy.mine, vehicle.faction, { splash, weapon: name });
    this.world.add(new Hazard(shot.origin, vehicle.id, mine));
  }

  /**
   * Mines (walker spike): each ages; a tripped one goes off; an armed one
   * goes off when an enemy of its layer's side has any of its hull within the
   * trigger radius. Its blast is its layer's weapon's `splash`, sparing no one
   * (it hurts its own side too; weapons design §10).
   */
  private stepMines(): void {
    // Decide first, then go off: a mine tripped by one going off now waits a tick, so chains ripple.
    const going: { hazard: Hazard; mine: Mine }[] = [];
    for (const hazard of this.world.ofType(Hazard)) {
      const mine = hazard.mine;
      if (mine === undefined || this.world.isRemoving(hazard.id)) {
        continue;
      }
      mine.step(TICK_SECONDS);
      if (mine.isTripped || (mine.armed && this.enemyOnMine(hazard, mine))) {
        going.push({ hazard, mine });
      }
    }
    for (const { hazard, mine } of going) {
      this.detonate(hazard, mine);
    }
  }

  private enemyOnMine(hazard: Hazard, mine: Mine): boolean {
    const center = hazard.transform.position;
    return this.world.ofType(Vehicle).some((vehicle) => {
      // Anti-tank mines: a soldier's weight doesn't set them off.
      if (
        vehicle.faction === mine.faction ||
        vehicle.health.depleted ||
        vehicle.infantry !== undefined
      ) {
        return false;
      }
      const nearest = closestPointOnHull(vehicle.def.hull, vehicle.transform, center);
      return nearest.distanceTo(center) <= mine.def.triggerRadius;
    });
  }

  private detonate(hazard: Hazard, mine: Mine): void {
    this.world.remove(hazard.id);
    this.events.emit('MineDetonated', { mine: hazard.id, point: hazard.transform.position });
    this.blast({
      point: hazard.transform.position,
      splash: mine.blast.splash,
      weapon: mine.blast.weapon,
      attacker: hazard.owner,
      spared: [],
    });
  }

  /**
   * Whether a blast reaches `target`: nothing but other vehicles stands on the
   * line from the blast to its center. Cover (walls, pillars, crates) blocks
   * splash; tanks don't shield each other, so the line passes through them.
   */
  private blastReaches(blast: Vec2, target: Vehicle): boolean {
    return this.lineReaches(blast, target, target.transform.position);
  }

  /**
   * Whether a thin line from `from` reaches `target` at `aim` (a point of its
   * hull, or its center): nothing but other vehicles in the way. The line runs
   * a little past `aim` into the hull, so it meets the target itself.
   */
  private lineReaches(start: Vec2, target: Entity, aim: Vec2): boolean {
    const inward = target.transform.position.sub(aim);
    const end =
      inward.length() > 1e-6 ? aim.add(inward.scale(Math.min(1, 0.1 / inward.length()))) : aim;
    let from = start;
    const skip = this.bodies.soldiers(undefined, target.id);
    for (let pass = 0; pass < MAX_SPLASH_PASSES; pass++) {
      if (from.distanceTo(end) < SPLASH_RAY_RADIUS) {
        return true;
      }
      const hit = this.physics.castCircle(from, end, SPLASH_RAY_RADIUS, undefined, skip);
      const struck = hit === undefined ? undefined : this.bodies.entityOf(hit.body);
      if (hit === undefined || struck?.id === target.id) {
        return true;
      }
      if (!(struck instanceof Vehicle)) {
        return false;
      }
      // Another tank: carry on from inside it, ignoring its body.
      const ignore = this.bodies.bodyOf(struck.id);
      const beyond = this.physics.castCircle(hit.point, end, SPLASH_RAY_RADIUS, ignore, skip);
      const next = beyond === undefined ? undefined : this.bodies.entityOf(beyond.body);
      if (beyond === undefined || next?.id === target.id) {
        return true;
      }
      if (!(next instanceof Vehicle)) {
        return false;
      }
      from = beyond.point;
    }
    return false;
  }

  /**
   * Plan D7: a `breaksCover` weapon (the cannon) destroys a destructible prop
   * (a crate) in one hit, through the normal removal path; its collider goes at
   * the next tick's physics sync. Other shots just stop on it.
   */
  private hitCover(prop: Prop, projectile: Projectile, point: Vec2): void {
    if (prop.health !== undefined) {
      const amount = projectile.weapon.damage * projectile.damageScale;
      this.damageBarricade(prop, amount, projectile.owner, projectile.weapon.name, point);
      return;
    }
    if (prop.destructible && projectile.weapon.breaksCover) {
      this.world.remove(prop.id);
      this.navStale = true;
    }
  }

  /** True once a shoved wreck has gone far enough from where the nav grids have it (W6). */
  private wrecksMoved(): boolean {
    const { distance, turn } = WRECKS.regrid;
    for (const prop of this.world.ofType(Prop)) {
      const was = prop.movable ? this.navPlaces.get(prop.id) : undefined;
      if (
        was !== undefined &&
        (was.position.distanceTo(prop.transform.position) > distance ||
          Math.abs(angleDelta(was.heading, prop.transform.heading)) > turn)
      ) {
        return true;
      }
    }
    return false;
  }

  /** Walls, plus every prop still standing (called after removals, so a broken crate's cells reopen). */
  private buildNavGrids(arena: Arena): void {
    const cover = this.world.ofType(Prop).map(boxOfProp);
    this.navProps = cover.length;
    this.navPlaces = new Map(
      this.world
        .ofType(Prop)
        .filter((prop) => prop.movable)
        .map((prop) => [prop.id, prop.transform]),
    );
    const bounds = {
      minX: -arena.halfWidth,
      maxX: arena.halfWidth,
      minZ: -arena.halfDepth,
      maxZ: arena.halfDepth,
    };
    const obstacles = [...arena.walls, ...cover];
    this.nav = new NavGrid(bounds, obstacles, NAV_GRID);
    this.footNav = new NavGrid(bounds, obstacles, FOOT_GRID);
    const fixed = this.world.ofType(Prop).filter((prop) => !prop.movable);
    this.shoveNav =
      fixed.length === cover.length
        ? this.nav
        : new NavGrid(bounds, [...arena.walls, ...fixed.map(boxOfProp)], NAV_GRID);
  }

  /** Walls never change, so they are added once, as plain static boxes rather than entities. */
  private addWalls(arena: Arena): void {
    for (const wall of arena.walls) {
      this.physics.addStaticBox({ ...wall, heading: 0 });
    }
  }
}

/** A prop as cover on the nav grids, turned as it stands. */
function boxOfProp(prop: Prop): BoxDef {
  return {
    center: prop.transform.position,
    width: prop.size.width,
    depth: prop.size.depth,
    heading: prop.transform.heading,
  };
}

/** The vehicle (not a soldier) nearest a shoved wreck's hull: the one shoving it. */
function shoverOf(wreck: Prop, vehicles: readonly Vehicle[]): EntityId | undefined {
  const box = { length: wreck.size.depth, width: wreck.size.width };
  let best: { id: EntityId; gap: number } | undefined;
  for (const vehicle of vehicles) {
    if (vehicle.infantry !== undefined) {
      continue;
    }
    const at = vehicle.transform.position;
    const gap = closestPointOnHull(box, wreck.transform, at).distanceTo(at);
    if (best === undefined || gap < best.gap) {
      best = { id: vehicle.id, gap };
    }
  }
  return best?.id;
}

function isSoldier(entity: Entity | undefined): boolean {
  return entity instanceof Vehicle && entity.infantry !== undefined;
}
