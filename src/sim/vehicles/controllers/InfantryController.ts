import { chooseCoverSpot } from '../../ai/CoverSpots';
import { allyInLineOfFire, canSee, leadPoint, nearestHostile } from '../../ai/gunnery';
import type { InfantryAiDef } from '../../ai/InfantryAiDef';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { SmokeWatch } from '../../ai/SmokeWatch';
import { chooseSoldierSpot } from '../../ai/soldierSpots';
import type { Squad } from '../../ai/Squad';
import { angleDelta } from '../../core/angles';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { AiDebug, AiState, EnemyController } from './AiDebug';
import type { ControllerContext } from './Controller';

/** On the move he faces this far ahead along his way (u). */
const LOOK_DISTANCE = 10;
/** A fifth either way, so a squad doesn't move in step: shooting times, and how fast each walks. */
const VARIETY = 0.2;
/** Looks for a new spot this often while he has none (s). */
const RETRY_TIME = 0.25;
/** Out of sight this long, he goes to find the target (s). */
const LOST_SIGHT_TIME = 1;
/** Half the width (u) checked for vehicles of his own side before firing. */
const ALLY_CHECK_RADIUS = 0.2;
/** Reload at or above this counts as loaded (`mainGunReload` is 0 … 1). */
const LOADED = 0.999;
/** Squadmates nearer than this (u) are stepped away from. */
const ELBOW_ROOM = 0.7;
/** This near (u) the middle of the squad's ground, he is there. */
const AT_GROUND = 1;
/** A vehicle coming at him slower than this (u/s) is no reason to jump. */
const RUSH_SPEED = 1;

type Aim = Pick<VehicleCommand, 'aimPoint' | 'firePrimary'>;

/**
 * One soldier on foot (infantry plan). He decides for himself: he picks a spot
 * near his squad's ground, shoots from it, ducks behind cover if there is any
 * close, and comes back up. The `Squad` he shares with the others only says
 * roughly where to fight, which spots are taken, and whether enough of them
 * are shooting for him to leave his. He jumps out of a vehicle's way, and in
 * smoke he stays put and holds fire.
 *
 * Deterministic: decisions depend only on the tick, the world, his squad and his own state.
 */
export class InfantryController implements EnemyController {
  private readonly follower: PathFollower;
  private readonly smoke = new SmokeWatch();
  private mode: AiState = 'idle';
  private spot: Vec2 | undefined;
  private modeTicks = 0;
  private hiddenTicks = 0;
  private ticksWithoutSight = 0;
  private wasLoaded = true;
  /** Has shot from here long enough, or can't see from here: the next spot should be another one. */
  private shifting = false;
  private holding = false;
  private allyInLine = false;

  constructor(
    private readonly def: InfantryAiDef,
    readonly squad: Squad,
  ) {
    this.follower = new PathFollower(def.driving, TICK_SECONDS);
  }

  get debug(): AiDebug {
    return {
      state: this.mode,
      spot: this.spot,
      path: this.follower.remaining,
      allyInLine: this.allyInLine,
    };
  }

  decide({ tick, vehicle, world }: ControllerContext): VehicleCommand {
    const target = nearestHostile(world, vehicle);
    if (target === undefined) {
      this.enter('idle');
      this.squad.report(vehicle.id, undefined, false);
      return IDLE_COMMAND;
    }
    this.modeTicks++;
    this.squad.update(world, vehicle, target, tick);
    const seen = canSee(world, vehicle, target);
    this.smoke.update(world, vehicle, target, seen);
    const command = this.act(vehicle, target, world, tick, seen);
    const covering = this.mode === 'engage' && seen;
    this.squad.report(vehicle.id, this.spot ?? vehicle.transform.position, covering);
    return command;
  }

  private act(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
    seen: boolean,
  ): VehicleCommand {
    if (self.pinned) {
      return this.stayDown('pinned');
    }
    const dodge = dodgeFrom(self, target, this.def.dodgeWithin);
    if (dodge !== undefined) {
      this.enter('advance');
      this.spot = undefined;
      return { ...IDLE_COMMAND, move: dodge, aimPoint: target.transform.position };
    }
    if (this.smoke.blind) {
      return this.stayDown('blind');
    }
    switch (this.mode) {
      case 'engage':
        return this.engage(self, target, world, seen);
      case 'cover':
        return this.duck(self, target, world);
      case 'advance':
        break;
      default:
        this.enter('advance');
        this.spot = undefined;
    }
    return this.advance(self, target, world, tick, seen);
  }

  private enter(mode: AiState): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    this.modeTicks = 0;
    this.hiddenTicks = 0;
    this.ticksWithoutSight = 0;
    this.holding = false;
    this.allyInLine = false;
    // Time spent standing, hiding or lying low isn't time stuck.
    this.follower.stop();
  }

  private stayDown(mode: 'pinned' | 'blind'): VehicleCommand {
    this.enter(mode);
    this.spot = undefined;
    return IDLE_COMMAND;
  }

  /** Walks to a spot of his own; already in a place to shoot from, he shoots. */
  private advance(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
    seen: boolean,
  ): VehicleCommand {
    const every = Math.round(RETRY_TIME / TICK_SECONDS);
    // Staggered by id, like the tanks' planning (M4 plan D3).
    if (this.spot === undefined && (tick + self.id) % every === 0) {
      this.headFor(this.findSpot(self, target, world), self, world);
    }
    const step = this.follower.update(self.transform);
    if (step.status === 'replan' && this.spot !== undefined) {
      this.headFor(this.spot, self, world);
    } else if (step.status === 'gave-up') {
      this.spot = undefined;
    } else if (this.spot !== undefined && (step.status === 'arrived' || step.status === 'idle')) {
      if (seen && this.inRange(self, target)) {
        this.enter('engage');
        this.shifting = false;
      } else {
        // He stops a step short of a spot, and can see less from there. Another
        // one then, or he would pick this one again for good (found by a soak run).
        this.spot = undefined;
        this.shifting = true;
      }
    }
    const command = walk(self, world, this.squad, step);
    return this.def.fireOnMove && seen && this.inRange(self, target)
      ? { ...command, ...this.aimAndFire(self, target, world, seen) }
      : command;
  }

  /** A spot of his own near the squad's ground, or failing that the ground itself, or the target. */
  private findSpot(self: VehicleView, target: VehicleView, world: SimQueries): Vec2 {
    const { squad, def } = this;
    const spot = chooseSoldierSpot(world, self, target, squad, def.maxRange, this.shifting);
    if (spot !== undefined) {
      return spot;
    }
    // Already on the squad's ground with nothing to shoot from there: go and look for the target,
    // or he would "arrive" where he stands for good.
    const { anchor } = squad;
    const there = anchor !== undefined && anchor.distanceTo(self.transform.position) < AT_GROUND;
    return anchor === undefined || there ? target.transform.position : anchor;
  }

  private headFor(spot: Vec2, self: VehicleView, world: SimQueries): void {
    const from = self.transform.position;
    this.spot = spot;
    this.follower.setPath(world.findPath(from, spot, self.id) ?? [], from, false);
  }

  private engage(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): VehicleCommand {
    this.ticksWithoutSight = seen ? 0 : this.ticksWithoutSight + 1;
    const loaded = self.mainGunReload >= LOADED;
    const justFired = this.wasLoaded && !loaded;
    this.wasLoaded = loaded;
    if (this.ticksWithoutSight * TICK_SECONDS >= LOST_SIGHT_TIME || !this.inRange(self, target)) {
      this.moveOn();
      return IDLE_COMMAND;
    }
    const done = this.def.duckToReload
      ? justFired
      : this.modeTicks * TICK_SECONDS >= this.def.shootTime * vary(self.id);
    if (done && this.squad.mayLeave(self.id)) {
      this.leave(self, target, world);
    }
    return { ...IDLE_COMMAND, ...this.aimAndFire(self, target, world, seen) };
  }

  /** Enough of the others are shooting: catch up with the squad, or duck, or else shift a little. */
  private leave(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const { anchor, def } = this.squad;
    const strayed =
      anchor !== undefined && anchor.distanceTo(self.transform.position) > def.leash + 0.5;
    const taken = this.squad.spotsBut(self.id);
    const cover = strayed
      ? undefined
      : chooseCoverSpot(world, self, target, this.def.hide, false, taken);
    if (cover === undefined) {
      this.moveOn();
      this.shifting = true;
      return;
    }
    this.enter('cover');
    this.headFor(cover, self, world);
  }

  private moveOn(): void {
    this.enter('advance');
    this.spot = undefined;
  }

  /** Behind cover until he is loaded and has caught his breath; then up again. */
  private duck(self: VehicleView, target: VehicleView, world: SimQueries): VehicleCommand {
    const { lingerTime, maxTime } = this.def.hide;
    const step = this.follower.update(self.transform);
    const there = step.status === 'arrived' || step.status === 'idle';
    this.hiddenTicks = there ? this.hiddenTicks + 1 : 0;
    const loaded = self.mainGunReload >= LOADED;
    const rested = this.hiddenTicks * TICK_SECONDS >= lingerTime * vary(self.id);
    const failed = step.status === 'gave-up' || step.status === 'replan';
    if ((rested && loaded) || failed || this.modeTicks * TICK_SECONDS >= maxTime) {
      this.moveOn();
    }
    const command = walk(self, world, this.squad, step);
    return there ? { ...command, aimPoint: target.transform.position } : command;
  }

  private aimAndFire(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): Aim {
    const { gun } = this.def;
    const aimPoint = leadPoint(self, target, gun.aimLead);
    const off = angleDelta(self.turret.heading, aimPoint.sub(self.turretPivot()).heading());
    const tolerance = gun.tolerance * (this.holding ? gun.holdSlack : 1);
    const onTarget = seen && Math.abs(off) <= tolerance;
    this.allyInLine = onTarget && allyInLineOfFire(world, self, target, ALLY_CHECK_RADIUS);
    this.holding = onTarget && !this.allyInLine;
    return { aimPoint, firePrimary: this.holding };
  }

  private inRange(self: VehicleView, target: VehicleView): boolean {
    return self.transform.position.distanceTo(target.transform.position) <= this.def.maxRange;
  }
}

/** 0.8 … 1.2, fixed for each soldier: some are quicker than others. */
function vary(id: number): number {
  return 1 - VARIETY + 2 * VARIETY * ((id * 0.618) % 1);
}

/** A path step as walking: at the next point, with room for the elbows, or back and to one side when stuck. */
function walk(
  self: VehicleView,
  world: SimQueries,
  squad: Squad,
  step: FollowStep,
): VehicleCommand {
  const { position, heading } = self.transform;
  let move = Vec2.ZERO;
  if (step.status === 'driving' && step.toward !== undefined) {
    move = step.toward
      .sub(position)
      .normalize()
      .add(elbowRoom(self, world, squad));
  } else if (step.status === 'unsticking') {
    move = Vec2.fromHeading(heading + Math.PI - (step.turn * Math.PI) / 4);
  }
  if (move.length() < 0.1) {
    return IDLE_COMMAND;
  }
  const way = move.normalize();
  const aimPoint = position.add(way.scale(LOOK_DISTANCE));
  return { ...IDLE_COMMAND, move: way.scale(Math.min(1, vary(self.id))), aimPoint };
}

/** A push away from squadmates right beside him: they pass through each other, but shouldn't look it. */
function elbowRoom(self: VehicleView, world: SimQueries, squad: Squad): Vec2 {
  let push = Vec2.ZERO;
  for (const id of squad.others(self.id)) {
    const other = world.vehicle(id);
    const apart = other && self.transform.position.sub(other.transform.position);
    const distance = apart?.length() ?? ELBOW_ROOM;
    if (apart !== undefined && distance > 1e-6 && distance < ELBOW_ROOM) {
      push = push.add(apart.scale((1 - distance / ELBOW_ROOM) / distance));
    }
  }
  return push;
}

/** Straight out of the way of a hostile vehicle bearing down on him; undefined if none is. */
function dodgeFrom(self: VehicleView, target: VehicleView, within: number): Vec2 | undefined {
  const apart = self.transform.position.sub(target.transform.position);
  const velocity = target.linearVelocity;
  const speed = velocity.length();
  if (speed < RUSH_SPEED || apart.length() > within) {
    return undefined;
  }
  const way = velocity.scale(1 / speed);
  const right = Vec2.fromHeading(way.heading() + Math.PI / 2);
  const aside = apart.dot(right);
  const clear = target.def.hull.width / 2 + self.def.hull.width;
  if (apart.dot(way) <= 0 || Math.abs(aside) > clear) {
    return undefined;
  }
  return right.scale(aside < 0 ? -1 : 1);
}
