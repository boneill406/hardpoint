import { chooseCorner, peekFrom, type Corner } from '../../ai/Corners';
import { inFire, inFlamerReach, wayOut } from '../../ai/fireSense';
import { friendInFlame } from '../../ai/friendlyLines';
import { allyInLineOfFire, canSee, leadPoint, nearestHostile } from '../../ai/gunnery';
import type { InfantryAiDef } from '../../ai/InfantryAiDef';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { SmokeWatch } from '../../ai/SmokeWatch';
import { chooseSoldierSpot } from '../../ai/soldierSpots';
import type { Squad, Team } from '../../ai/Squad';
import { angleDelta } from '../../core/angles';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import { inLane } from '../lane';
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
/** How far ahead he watches for fire (u). */
const FIRE_LOOKAHEAD = 0.9;
/** A friend in the line of fire this long, and he finds another place to shoot from (s). */
const BLOCKED_TIME = 0.8;
/** Stepping to a place right beside him, this near (u) is there. */
const STEP_ARRIVE = 0.1;
/** Leaning out or stepping back takes at most this long (s); longer, something is wrong with the corner. */
const STEP_TIME = 2.5;
/** He walks aside from an enemy vehicle this fast (u/s). Slower is no danger; from a faster one he must jump. */
const CREEP = { from: 0.3, to: 3 };
/** He keeps this much (u) in front of a friendly tank clear, even when it is standing. */
const FRIEND_ROOM = 1.5;

type Aim = Pick<VehicleCommand, 'aimPoint' | 'firePrimary'>;

/**
 * One soldier on foot (infantry plan). He keeps to cover on his way to a corner
 * near his team's ground, leans out just far enough to see you, shoots, and
 * steps back; with no corner near, he shoots from open ground and shifts about.
 * The `Squad` he shares with the others says where each team's ground is, which
 * spots are taken, and whether enough of them are shooting for him to stop.
 */
export class InfantryController implements EnemyController {
  private readonly follower: PathFollower;
  private readonly smoke = new SmokeWatch();
  private mode: AiState = 'idle';
  private spot: Vec2 | undefined;
  /** The corner he fights from, if there is one: `spot` is where he hides behind it. */
  private corner: Corner | undefined;
  private modeTicks = 0;
  private hiddenTicks = 0;
  /** Comes out from behind cover only after this long there (s): none on arriving, a breather after shooting. */
  private rest = 0;
  private blockedTicks = 0;
  private ticksWithoutSight = 0;
  private wasLoaded = true;
  /** Has shot from here long enough, or can't see from here: the next spot should be another one. */
  private shifting = false;
  private holding = false;
  private allyInLine = false;

  constructor(
    private readonly def: InfantryAiDef,
    readonly squad: Squad,
    private readonly team: Team = 'base',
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
      this.squad.report(vehicle.id, this.team, undefined, false);
      return IDLE_COMMAND;
    }
    this.modeTicks++;
    this.squad.update(world, vehicle, this.team, target, tick);
    const seen = canSee(world, vehicle, target);
    this.smoke.update(world, vehicle, target, seen);
    const command = this.act(vehicle, target, world, tick, seen);
    const covering = this.mode === 'engage' && seen;
    const place = this.spot ?? vehicle.transform.position;
    this.squad.report(vehicle.id, this.team, place, covering);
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
    if (this.threatenedByFire(self, target, world)) {
      this.moveOn();
      const move = wayOut(world, self, target);
      const fire = seen && this.inRange(self, target) && !inFire(world, self.transform.position);
      const aim = fire
        ? this.aimAndFire(self, target, world, seen)
        : { aimPoint: target.transform.position };
      return { ...IDLE_COMMAND, ...(move === undefined ? {} : { move }), ...aim };
    }
    const dodge = stepAside(self, world, this.def.dodgeWithin);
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
        return this.hide(self, target, world, seen);
      case 'peek':
        return this.peek(self, target, world, seen);
      case 'advance':
        break;
      default:
        this.enter('advance');
        this.spot = undefined;
    }
    return this.advance(self, target, world, tick, seen);
  }

  /**
   * Standing in or right by fire, or in reach of your flamethrower: he drops
   * everything and gets clear. A flamer himself comes close regardless.
   */
  private threatenedByFire(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    const here = self.transform.position;
    return inFire(world, here) || (self.flameRange === 0 && inFlamerReach(target, here));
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
    this.blockedTicks = 0;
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
      this.headFor(this.findSpot(self, target, world), self, target, world);
    }
    const step = this.follower.update(self.transform);
    if (step.status === 'replan' && this.spot !== undefined) {
      this.headFor(this.spot, self, target, world);
    } else if (step.status === 'gave-up') {
      this.spot = undefined;
    } else if (this.spot !== undefined && (step.status === 'arrived' || step.status === 'idle')) {
      this.arrive(self, target, seen);
    }
    const command = walk(self, world, this.squad, step);
    if (command.move !== undefined && this.fireAhead(self, command.move, world)) {
      return this.stopShort(self, target, world, tick);
    }
    if (!seen || !this.inRange(self, target)) {
      // Gun trained on where the target is, so he comes round the corner ready.
      const near = this.distance(self, target) <= this.def.maxRange;
      return near ? { ...command, aimPoint: target.transform.position } : command;
    }
    return this.def.fireOnMove
      ? { ...command, ...this.aimAndFire(self, target, world, seen) }
      : command;
  }

  /** The next step or two of his way has caught fire since he chose it. */
  private fireAhead(self: VehicleView, move: Vec2, world: SimQueries): boolean {
    const ahead = self.transform.position.add(move.normalize().scale(FIRE_LOOKAHEAD));
    return inFire(world, ahead);
  }

  /** Stands where he is and looks for another way; if the fire is at the spot itself, another spot. */
  private stopShort(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    if (this.spot !== undefined && (tick + self.id) % Math.round(RETRY_TIME / TICK_SECONDS) === 0) {
      if (inFire(world, this.spot)) {
        this.moveOn();
      } else {
        this.headFor(this.spot, self, target, world);
      }
    }
    return { ...IDLE_COMMAND, aimPoint: target.transform.position };
  }

  /** At the place he was making for: behind his corner, or somewhere open to shoot from. */
  private arrive(self: VehicleView, target: VehicleView, seen: boolean): void {
    if (this.corner !== undefined) {
      this.enter('cover');
      this.rest = 0;
      this.shifting = false;
    } else if (seen && this.inRange(self, target)) {
      this.enter('engage');
      this.shifting = false;
    } else {
      // He stops a step short of a spot, and can see less from there. Another
      // one then, or he would pick this one again for good (found by a soak run).
      this.spot = undefined;
      this.shifting = true;
    }
  }

  /** A corner near his team's ground; or open ground there; or failing that the ground itself, or the target. */
  private findSpot(self: VehicleView, target: VehicleView, world: SimQueries): Vec2 {
    const { squad, def, team } = this;
    const anchor = squad.anchorOf(team);
    this.corner = anchor && this.findCorner(self, target, world, anchor, squad.defOf(team).leash);
    const spot =
      this.corner?.hide ??
      chooseSoldierSpot(world, self, target, squad, team, def.maxRange, this.shifting);
    if (spot !== undefined) {
      return spot;
    }
    // Already on the squad's ground with nothing to shoot from there: go and look for the target,
    // or he would "arrive" where he stands for good.
    const there = anchor !== undefined && anchor.distanceTo(self.transform.position) < AT_GROUND;
    return anchor === undefined || there ? target.transform.position : anchor;
  }

  private findCorner(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    center: Vec2,
    reach: number,
  ): Corner | undefined {
    const { squad, team } = this;
    const { peek, maxRange } = this.def;
    const grid = world.footGrid;
    if (peek === undefined || grid === undefined) {
      return undefined;
    }
    const { minRange, spacing } = squad.defOf(team);
    const unsafe = (place: Vec2): boolean => inFire(world, place);
    const taken = squad.spotsBut(self.id);
    // Changing places: not the corner he is at.
    const left = this.shifting ? [...taken, self.transform.position] : taken;
    const search = { center, reach, minRange, maxRange, taken: left, spacing, unsafe };
    return chooseCorner(world, grid, self, target, peek, search);
  }

  private headFor(spot: Vec2, self: VehicleView, target: VehicleView, world: SimQueries): void {
    const from = self.transform.position;
    const stealth = { watcher: target.transform.position, def: this.def.stealth };
    this.spot = spot;
    this.follower.setPath(world.findPath(from, spot, self.id, stealth) ?? [], from, false);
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
    this.blockedTicks = this.allyInLine ? this.blockedTicks + 1 : 0;
    if (this.blockedTicks * TICK_SECONDS >= BLOCKED_TIME && this.squad.mayLeave(self.id)) {
      this.moveOn();
      this.shifting = true;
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

  /** Enough of the others are shooting: step back behind his corner, or find one, or else shift a little. */
  private leave(self: VehicleView, target: VehicleView, world: SimQueries): void {
    if (this.corner !== undefined && !this.strayed(self)) {
      this.enter('cover');
      this.rest = (this.def.peek?.restTime ?? 0) * vary(self.id);
      return;
    }
    this.moveOn();
    this.shifting = true;
    const here = self.transform.position;
    const reach = this.def.peek?.search ?? 0;
    const corner = this.strayed(self)
      ? undefined
      : this.findCorner(self, target, world, here, reach);
    if (corner !== undefined) {
      this.corner = corner;
      this.headFor(corner.hide, self, target, world);
    }
  }

  /** His team has gone on to other ground. */
  private strayed(self: VehicleView): boolean {
    const anchor = this.squad.anchorOf(this.team);
    const { leash } = this.squad.defOf(this.team);
    return anchor !== undefined && anchor.distanceTo(self.transform.position) > leash + 1.5;
  }

  private moveOn(): void {
    this.enter('advance');
    this.spot = undefined;
    this.corner = undefined;
  }

  /** Behind his corner until he is loaded and has caught his breath; then out again, unless you have moved and can see him there. */
  private hide(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): VehicleCommand {
    const { corner } = this;
    if (corner === undefined || inFire(world, corner.hide) || inFire(world, corner.peek)) {
      this.moveOn();
      return IDLE_COMMAND;
    }
    const there = self.transform.position.distanceTo(corner.hide) <= STEP_ARRIVE;
    this.hiddenTicks = there ? this.hiddenTicks + 1 : 0;
    const late = !there && this.modeTicks * TICK_SECONDS >= STEP_TIME;
    if (late || (there && (seen || this.strayed(self)))) {
      this.moveOn();
      return IDLE_COMMAND;
    }
    const rested = there && this.hiddenTicks * TICK_SECONDS >= this.rest;
    if (rested && self.mainGunReload >= LOADED) {
      this.leanOut(corner, target, world);
    }
    return stepTo(self, corner.hide, target, 1);
  }

  /** The target may have moved: work out afresh how far he has to lean to see it. */
  private leanOut(corner: Corner, target: VehicleView, world: SimQueries): void {
    const { peek: def } = this.def;
    const at = target.transform.position;
    const peek = def && world.footGrid && peekFrom(world.footGrid, corner.hide, at, def);
    if (peek === undefined) {
      this.moveOn();
      return;
    }
    this.corner = { hide: corner.hide, peek };
    this.enter('peek');
  }

  /** Slices the pie: sideways, gun up, stopping the moment he sees you, so you see no more of him than that. */
  private peek(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): VehicleCommand {
    const { corner } = this;
    if (seen && this.inRange(self, target)) {
      this.enter('engage');
      return this.engage(self, target, world, seen);
    }
    const out =
      corner === undefined || self.transform.position.distanceTo(corner.peek) <= STEP_ARRIVE;
    if (
      corner === undefined ||
      out ||
      inFire(world, corner.peek) ||
      this.modeTicks * TICK_SECONDS >= STEP_TIME
    ) {
      this.moveOn();
      this.shifting = true;
      return IDLE_COMMAND;
    }
    return stepTo(self, corner.peek, target, this.def.peek?.pace ?? 1);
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
    this.allyInLine =
      onTarget &&
      (allyInLineOfFire(world, self, target, ALLY_CHECK_RADIUS) || friendInFlame(world, self));
    this.holding = onTarget && !this.allyInLine;
    return { aimPoint, firePrimary: this.holding };
  }

  private inRange(self: VehicleView, target: VehicleView): boolean {
    return this.distance(self, target) <= this.def.maxRange;
  }

  private distance(self: VehicleView, target: VehicleView): number {
    return self.transform.position.distanceTo(target.transform.position);
  }
}

/** 0.8 … 1.2, fixed for each soldier: some are quicker than others. */
function vary(id: number): number {
  return 1 - VARIETY + 2 * VARIETY * ((id * 0.618) % 1);
}

/** Straight to a place right beside him, gun on the target all the while. */
function stepTo(self: VehicleView, to: Vec2, target: VehicleView, pace: number): VehicleCommand {
  const aimPoint = target.transform.position;
  const way = to.sub(self.transform.position);
  const distance = way.length();
  if (distance <= STEP_ARRIVE) {
    return { ...IDLE_COMMAND, aimPoint };
  }
  return { ...IDLE_COMMAND, move: way.scale(pace / distance), aimPoint };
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

/**
 * On foot out of the way of a vehicle; undefined if none needs it. A friendly
 * one he clears early, so it needn't stop. From an enemy at speed walking is
 * no use: he jumps, or not (`runOver.ts`).
 */
function stepAside(self: VehicleView, world: SimQueries, within: number): Vec2 | undefined {
  for (const vehicle of world.vehicles()) {
    if (vehicle.def.infantry !== undefined) {
      continue;
    }
    const speed = vehicle.linearVelocity.length();
    const moving = speed >= CREEP.from;
    const way = moving ? vehicle.linearVelocity.heading() : vehicle.transform.heading;
    const friend = vehicle.faction === self.faction;
    const matters = friend || (moving && speed <= CREEP.to);
    const aside = matters && inLane(vehicle, self, way, moving ? within : FRIEND_ROOM);
    if (aside) {
      return aside;
    }
  }
  return undefined;
}
