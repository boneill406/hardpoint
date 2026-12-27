import { nextBound } from '../../ai/bounds';
import { chooseCorner, cornerAt, type Corner, type CornerSearch } from '../../ai/Corners';
import { inFire, inFlamerReach, wayOut } from '../../ai/fireSense';
import { closestPointOnHull } from '../../combat/splash';
import { friendInFlame } from '../../ai/friendlyLines';
import { Grenadier } from '../../ai/Grenadier';
import { Rally } from '../../ai/Rally';
import { allyInLineOfFire, canSee, leadPoint, nearestHostile } from '../../ai/gunnery';
import type { InfantryAiDef } from '../../ai/InfantryAiDef';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { SmokeWatch } from '../../ai/SmokeWatch';
import { chooseSoldierSpot, type SpotSearch } from '../../ai/soldierSpots';
import type { Squad, Team } from '../../ai/Squad';
import { underAim } from '../../ai/underAim';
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
/** Squadmates nearer than this (u) are stepped away from... */
const ELBOW_ROOM = 0.7;
/** ...but never harder than this against his way (1): crowded round, he was pushed off it for good. */
const ELBOW_PUSH = 0.5;
/** Vehicles nearer than this (u) are too. */
const HULL_ROOM = 0.8;
/** A spot this close to a hull is taken up by it, u. */
const STANDING_ROOM = 0.5;
/** He gives up on such a spot once this near it, u: the tank may have left by then. */
const SPOT_IN_VIEW = 3;
/** This near (u) the middle of the squad's ground, he is there. */
const AT_GROUND = 1;
/** In your sight, the furthest (u) he walks in the open to a place to shoot from: a step aside (P2b). */
const STEP = 2.5;
/** Sliding along a hull, less of his way than this (of 1) left is no side to go by. */
const LEAST_SLIDE = 0.3;
/** How far ahead he watches for fire (u). */
const FIRE_LOOKAHEAD = 0.9;
/** A friend in the line of fire this long, and he finds another place to shoot from (s). */
const BLOCKED_TIME = 0.8;
/** Stepping to a place right beside him, this near (u) is there. */
const STEP_ARRIVE = 0.1;
/** This near (u) his place, he brings his gun round to the target; until then he looks where he runs. */
const GUN_UP = 1;
/** Follows a moving target along his cover once its line has shifted this much (u). */
const SHUFFLE = 0.12;
/** Behind his corner, give or take this (u): he shuffles along as you move. */
const IN_PLACE = 0.35;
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
  /** Between fights: after the nearest player of his side (allies). */
  private readonly rally = new Rally();
  private readonly smoke = new SmokeWatch();
  /** Only for a soldier with grenades (P3). */
  private readonly grenadier: Grenadier | undefined;
  /** Winding up a throw: where at, if you're out of sight, and what he was doing before. */
  private throwAt: Vec2 | undefined;
  private resume: AiState = 'advance';
  private mode: AiState = 'idle';
  private spot: Vec2 | undefined;
  /** The corner he fights from, if there is one: `spot` is where he hides behind it. */
  private corner: Corner | undefined;
  /** His team's ground when he chose his place. */
  private ground: Vec2 | undefined;
  /** The cover he last left: not there again straight away. */
  private behind: Vec2 | undefined;
  /** Dashing for the nearest cover already: he won't change his mind again before he is there. */
  private dashing = false;
  private modeTicks = 0;
  private hiddenTicks = 0;
  /** Comes out from behind cover only after this long there (s): none on arriving, a breather after shooting. */
  private rest = 0;
  private blockedTicks = 0;
  /** How long your gun has been on him, and his health when he last looked: either sends him down. */
  private aimedAtTicks = 0;
  /** Undefined before his first look: he can't have been hurt before then. */
  private health: number | undefined;
  private hurt = false;
  /** Turns taken at this corner. */
  private turns = 0;
  private burstTicks = 0;
  private ticksWithoutSight = 0;
  private wasLoaded = true;
  /** Has shot from here long enough, or can't see from here: the next spot should be another one. */
  private shifting = false;
  private holding = false;
  private allyInLine = false;
  /** This tick; whether his squad is in contact and his team fights from where it is then; whether he sees you in his range (P2a). */
  private now = 0;
  private contact = false;
  private inSight = false;
  /** Where he is going was chosen in contact: the place he was making for before may be past you. */
  private plannedInContact = false;
  /** ...and chosen with you in sight and range: otherwise it may be in the open in front of you. */
  private plannedInSight = false;
  /** The team ground his place was chosen near, if it was; undefined for cover he found for himself. */
  private spotFor: Vec2 | undefined;

  constructor(
    private readonly def: InfantryAiDef,
    readonly squad: Squad,
    private readonly team: Team = 'base',
  ) {
    this.follower = new PathFollower(def.driving, TICK_SECONDS);
    this.grenadier = def.grenade === undefined ? undefined : new Grenadier(def.grenade);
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
      this.squad.report(vehicle.id, this.team, undefined, false, false);
      const step = this.rally.step(tick, vehicle, world, this.follower);
      return step === undefined
        ? IDLE_COMMAND
        : walk(vehicle, world, this.squad, step, this.follower.remaining, false);
    }
    this.rally.reset();
    if (this.mode === 'idle') {
      this.follower.stop(); // the way to the player isn't the way to the fight
    }
    this.modeTicks++;
    this.squad.update(world, vehicle, this.team, target, tick);
    const seen = canSee(world, vehicle, target);
    this.senseDanger(vehicle, target, seen);
    this.sense(world, vehicle, target, tick, seen);
    this.smoke.update(world, vehicle, target, seen);
    this.grenadier?.watch(target, tick);
    const command = this.act(vehicle, target, world, tick, seen);
    // Shooting from his place, at a corner or in the open, he covers the others; throwing too.
    const firing = this.mode === 'engage' || this.mode === 'peek' || this.mode === 'throw';
    const covering = firing && seen;
    const place = this.spot ?? vehicle.transform.position;
    this.squad.report(vehicle.id, this.team, place, covering, this.mode === 'advance');
    return command;
  }

  private senseDanger(self: VehicleView, target: VehicleView, seen: boolean): void {
    const { current } = self.health;
    this.hurt = this.health !== undefined && current < this.health - 1e-9;
    this.health = current;
    const aimed = seen && underAim(target, self.transform.position);
    this.aimedAtTicks = aimed ? this.aimedAtTicks + 1 : 0;
  }

  /** Hit, under your gun, or seeing you in his range: his whole squad is in contact. */
  private sense(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
    seen: boolean,
  ): void {
    this.now = tick;
    this.inSight = seen && this.inRange(self, target);
    const alarmed = this.hurt || this.aimedAtTicks > 0 || this.inSight;
    this.squad.sense(world, self, target, tick, alarmed, seen);
    const fightsWhereItIs = this.squad.defOf(this.team).contact !== undefined;
    this.contact = fightsWhereItIs && this.squad.inContact(tick);
  }

  /** Hit, or looking down your barrel for longer than he can stand. */
  private get threatened(): boolean {
    return this.hurt || this.aimedAtTicks * TICK_SECONDS >= this.def.nerve;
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
    const dodge = stepAside(self, world, this.def.dodgeWithin, this.mode === 'advance');
    if (dodge !== undefined) {
      this.enter('advance');
      this.spot = undefined;
      return { ...IDLE_COMMAND, move: dodge, aimPoint: target.transform.position };
    }
    if (this.smoke.blind) {
      return this.stayDown('blind');
    }
    const thrown = this.throwing(self, target, world, tick, seen);
    if (thrown !== undefined) {
      return thrown;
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
   * A sergeant's grenade (P3): at a tank that has sat still in his sight, or
   * where the squad last saw one that hid. He stands and winds up for the
   * grenade's warning, aiming at you while he sees you, so it lands where you
   * are when he lets go; then he goes back to what he was doing. Hit, or
   * under your gun past his nerve, he gives it up.
   */
  private throwing(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
    seen: boolean,
  ): VehicleCommand | undefined {
    const grenade = this.def.grenade;
    if (this.grenadier === undefined || grenade === undefined) {
      return undefined;
    }
    if (this.mode === 'throw') {
      const thrown = self.utilityReload < LOADED;
      if (thrown || this.threatened || this.modeTicks * TICK_SECONDS > grenade.giveUp) {
        this.enter(this.resume);
        return undefined;
      }
      return this.windUp(target, seen);
    }
    if (this.threatened || this.dashing) {
      return undefined;
    }
    const at = this.grenadier.choose(self, target, world, this.squad, seen, tick);
    if (at === undefined) {
      return undefined;
    }
    this.resume = this.mode;
    this.throwAt = at;
    this.enter('throw');
    return this.windUp(target, seen);
  }

  private windUp(target: VehicleView, seen: boolean): VehicleCommand {
    const aimPoint = seen ? target.transform.position : this.throwAt;
    return { ...IDLE_COMMAND, aimPoint, fireUtility: true };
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
      this.spotFor = this.ground;
    }
    if (this.contact && this.groundMoved()) {
      // His team fights from somewhere else now: so does he.
      this.spot = undefined;
      this.corner = undefined;
      this.spotFor = undefined;
    }
    const unplanned = !this.plannedInContact || (this.inSight && !this.plannedInSight);
    if (this.contact && unplanned && this.spot !== undefined) {
      this.meetContact(self, target, world);
      if (this.mode === 'engage') {
        return this.engage(self, target, world, seen);
      }
    }
    if (seen && this.caughtInTheOpen(self)) {
      this.takeCover(self, target, world);
    }
    if (this.spotTakenUp(self, world)) {
      this.corner = undefined;
      this.arrive(self, target, seen);
    }
    const step = this.follower.update(self.transform);
    if (step.status === 'replan' && this.spot !== undefined) {
      this.headFor(this.spot, self, target, world);
    } else if (step.status === 'gave-up') {
      this.spot = undefined;
    } else if (this.spot !== undefined && (step.status === 'arrived' || step.status === 'idle')) {
      this.arrive(self, target, seen);
    }
    const command = walk(self, world, this.squad, step, this.follower.remaining, this.dashing);
    if (command.move !== undefined && this.fireAhead(self, command.move, world)) {
      return this.stopShort(self, target, world, tick);
    }
    if (!seen || !this.inRange(self, target)) {
      // He looks where he is running, and raises his gun as he gets there.
      const left = this.spot?.distanceTo(self.transform.position) ?? 0;
      const near = left <= GUN_UP && this.distance(self, target) <= this.def.maxRange;
      return near ? { ...command, aimPoint: target.transform.position } : command;
    }
    return this.def.fireOnMove
      ? { ...command, ...this.aimAndFire(self, target, world, seen) }
      : command;
  }

  /**
   * Contact (P2a), on his way somewhere he chose before it, or without you in
   * sight: seeing you in his range, he makes for the nearest cover in a dash,
   * or else fights from where he stands; out of sight, he chooses again, near
   * his team's new ground. Nearly there, or already making for cover close
   * by, he goes on.
   */
  private meetContact(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const before = !this.plannedInContact;
    this.plannedInContact = true;
    const { position } = self.transform;
    const dash = this.def.peek?.dash ?? 0;
    const left = this.spot?.distanceTo(position) ?? 0;
    if (left <= AT_GROUND || (this.corner !== undefined && left <= dash)) {
      this.plannedInSight ||= this.inSight;
      // Making for cover under your eyes: he runs (P2b).
      this.dashing ||= this.corner !== undefined && this.inSight;
      return;
    }
    if (!this.inSight) {
      if (before) {
        this.spot = undefined;
        this.corner = undefined;
      }
      return;
    }
    const corner = this.findCorner(self, target, world, position, dash);
    if (corner !== undefined) {
      this.corner = corner;
      this.dashing = true;
      this.headFor(corner.hide, self, target, world);
      return;
    }
    this.corner = undefined;
    this.spot = position;
    this.shifting = false;
    this.enter('engage');
  }

  /** Set off from his place: covered by the other team, his team's turn (P2c). */
  private mayMove(self: VehicleView): boolean {
    return this.squad.mayMove(self.id, this.now);
  }

  /** His team's ground is more than a leash from where it was when he chose his place by it. */
  private groundMoved(): boolean {
    const anchor = this.squad.anchorOf(this.team);
    const { leash } = this.squad.defOf(this.team);
    const was = this.spotFor;
    return was !== undefined && anchor !== undefined && anchor.distanceTo(was) > leash;
  }

  /** A tank has parked on the place he was making for: as near as he'll get. */
  private spotTakenUp(self: VehicleView, world: SimQueries): boolean {
    const { spot } = this;
    const near = spot !== undefined && spot.distanceTo(self.transform.position) < SPOT_IN_VIEW;
    return near && underHull(world, spot);
  }

  private caughtInTheOpen(self: VehicleView): boolean {
    const left = this.spot?.distanceTo(self.transform.position) ?? 0;
    // A short dash he sees through; on a long run he breaks for cover.
    return !this.dashing && left > (this.def.peek?.dash ?? Number.POSITIVE_INFINITY);
  }

  /** You see him: never mind where he was going, the closest cover, if that is nearer. */
  private takeCover(self: VehicleView, target: VehicleView, world: SimQueries): void {
    this.dashing = true;
    const { position } = self.transform;
    const left = this.spot?.distanceTo(position) ?? 0;
    const corner = this.findCorner(self, target, world, position, this.def.peek?.dash ?? 0);
    if (corner !== undefined && corner.hide.distanceTo(position) < left) {
      this.corner = corner;
      this.headFor(corner.hide, self, target, world);
    }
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
      this.turns = 0;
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

  /**
   * With you in sight and range (P2b), never a walk across open ground:
   * cover within a dash, or a place a step away, or where he stands.
   * Otherwise a corner near his team's ground; or open ground there; or, in
   * contact, open ground near him. Failing that the ground itself, or the
   * target.
   */
  private findSpot(self: VehicleView, target: VehicleView, world: SimQueries): Vec2 {
    const { squad, def, team, shifting } = this;
    const anchor = squad.anchorOf(team);
    this.ground = anchor;
    const { position } = self.transform;
    const open = (search: Omit<SpotSearch, 'shifting'>): Vec2 | undefined =>
      chooseSoldierSpot(world, self, target, squad, team, def.maxRange, { shifting, ...search });
    if (this.inSight) {
      this.corner = this.findCorner(self, target, world, position, def.peek?.dash ?? 0);
      this.dashing = this.corner !== undefined;
      // A step aside, but not away from his team: under your gun, step after step, he drifted off.
      const by = anchor && { center: anchor, radius: squad.defOf(team).leash };
      const step = open({ around: position, reach: STEP, ...(by ? { within: by } : {}) });
      // Changing places with nowhere a step away, further: staying put, he'd only leave again.
      const further = shifting ? open(anchor === undefined ? {} : { around: anchor }) : undefined;
      return this.corner?.hide ?? step ?? further ?? position;
    }
    // Any corner beats open ground: near his team if there is one, or else near him.
    this.corner =
      (anchor && this.findBound(self, target, world, anchor)) ??
      (anchor && this.findCorner(self, target, world, anchor, squad.defOf(team).leash)) ??
      this.findCorner(self, target, world, position, def.peek?.search ?? 0);
    const spot =
      this.corner?.hide ??
      open(anchor === undefined ? {} : { around: anchor }) ??
      (this.contact ? open({ around: position }) : undefined);
    if (spot !== undefined) {
      return spot;
    }
    // Already on the squad's ground with nothing to shoot from there: go and look for the target,
    // or he would "arrive" where he stands for good.
    const there = anchor !== undefined && anchor.distanceTo(position) < AT_GROUND;
    return anchor === undefined || there ? target.transform.position : anchor;
  }

  /** Still some way from his team's ground: the next cover on the way there. */
  private findBound(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    anchor: Vec2,
  ): Corner | undefined {
    const { peek } = this.def;
    if (peek === undefined || this.atGround(self)) {
      return undefined;
    }
    const { position } = self.transform;
    const search = this.searchAround(world, self, position, peek.dash);
    return nextBound(world, self, target, anchor, peek, search);
  }

  private atGround(self: VehicleView): boolean {
    const anchor = this.squad.anchorOf(this.team);
    const { leash } = this.squad.defOf(this.team);
    return anchor === undefined || anchor.distanceTo(self.transform.position) <= leash;
  }

  private searchAround(
    world: SimQueries,
    self: VehicleView,
    center: Vec2,
    reach: number,
  ): CornerSearch {
    const { minRange, spacing } = this.squad.defOf(this.team);
    const unsafe = (place: Vec2): boolean => inFire(world, place) || underHull(world, place);
    const taken = this.squad.spotsBut(self.id);
    // Changing places: not the corner he is at, nor back where he came from.
    const left = [
      ...taken,
      ...(this.shifting ? [self.transform.position] : []),
      ...(this.behind === undefined ? [] : [this.behind]),
    ];
    const { maxRange } = this.def;
    return { center, reach, minRange, maxRange, taken: left, spacing, unsafe };
  }

  private findCorner(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    center: Vec2,
    reach: number,
  ): Corner | undefined {
    const { peek } = this.def;
    const grid = world.footGrid;
    if (peek === undefined || grid === undefined) {
      return undefined;
    }
    const search = this.searchAround(world, self, center, reach);
    return chooseCorner(world, grid, self, target, peek, search);
  }

  private headFor(spot: Vec2, self: VehicleView, target: VehicleView, world: SimQueries): void {
    const from = self.transform.position;
    const stealth = { watcher: target.transform.position, def: this.def.stealth };
    this.spot = spot;
    this.spotFor = undefined;
    this.plannedInContact = this.squad.inContact(this.now);
    this.plannedInSight = this.inSight;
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
    const follow = this.followEdge(self, target, world);
    if (this.ticksWithoutSight * TICK_SECONDS >= LOST_SIGHT_TIME || !this.inRange(self, target)) {
      if (this.corner === undefined) {
        this.moveOn();
      } else {
        this.duck(self);
      }
      return IDLE_COMMAND;
    }
    const exposed = this.threatened || self.gunSpent;
    if (exposed && (this.corner !== undefined || this.modeTicks * TICK_SECONDS > 1)) {
      // Hit, aimed at, or nothing to shoot with: saving his skin needs nobody's leave.
      this.aimedAtTicks = 0;
      this.leave(self, target, world);
      return IDLE_COMMAND;
    }
    this.blockedTicks = this.allyInLine ? this.blockedTicks + 1 : 0;
    if (this.blockedTicks * TICK_SECONDS >= BLOCKED_TIME && this.mayMove(self)) {
      this.moveOn();
      this.shifting = true;
      return IDLE_COMMAND;
    }
    const done = this.def.duckToReload
      ? justFired
      : this.modeTicks * TICK_SECONDS >= this.def.shootTime * vary(self.id);
    // Ducking back behind his corner needs someone shooting; moving on, the other team holding (P2c).
    const ducking = this.corner !== undefined && !this.strayed(self);
    if (done && (ducking ? this.squad.mayLeave(self.id) : this.mayMove(self))) {
      this.leave(self, target, world);
    }
    return { ...IDLE_COMMAND, ...follow, ...this.aimAndFire(self, target, world, seen) };
  }

  /** Keeps just enough of him out to see you as you move: further along his wall, or back. */
  private followEdge(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
  ): Pick<VehicleCommand, 'move'> {
    const { corner } = this;
    const now = corner && this.refit(corner, target, world);
    if (now === undefined) {
      return {};
    }
    this.corner = now;
    const way = now.peek.sub(self.transform.position);
    const far = way.length();
    return far > SHUFFLE ? { move: way.scale((this.def.peek?.pace ?? 1) / far) } : {};
  }

  /** The same corner for where the target is now; undefined if it is no good any more. */
  private refit(corner: Corner, target: VehicleView, world: SimQueries): Corner | undefined {
    const { peek } = this.def;
    const at = target.transform.position;
    return peek && world.footGrid && cornerAt(world.footGrid, corner.edge, at, peek);
  }

  /** Back behind his corner. */
  private duck(self: VehicleView): void {
    this.enter('cover');
    this.turns++;
    this.rest = (this.def.peek?.restTime ?? 0) * vary(self.id + this.turns);
  }

  /** Enough of the others are shooting: step back behind his corner, or find one, or else shift a little. */
  private leave(self: VehicleView, target: VehicleView, world: SimQueries): void {
    if (this.corner !== undefined && !this.strayed(self)) {
      this.duck(self);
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

  /** His team has gone on to other ground since he chose his place. */
  private strayed(self: VehicleView): boolean {
    const anchor = this.squad.anchorOf(this.team);
    if (anchor === this.ground) {
      return false;
    }
    const { leash } = this.squad.defOf(this.team);
    return anchor !== undefined && anchor.distanceTo(self.transform.position) > leash + 1.5;
  }

  private moveOn(): void {
    this.enter('advance');
    this.spot = undefined;
    this.behind = this.corner?.hide ?? this.behind;
    this.corner = undefined;
    this.dashing = false;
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
    const now = this.refit(corner, target, world);
    if (now === undefined) {
      // You have come round it: somewhere else, and quick.
      this.moveOn();
      return IDLE_COMMAND;
    }
    this.corner = now;
    this.spot = now.hide;
    const off = self.transform.position.distanceTo(now.hide);
    const there = off <= IN_PLACE;
    this.hiddenTicks = there ? this.hiddenTicks + 1 : 0;
    const late = off > AT_GROUND && this.modeTicks * TICK_SECONDS >= STEP_TIME;
    if (late || (off <= STEP_ARRIVE && seen) || (this.strayed(self) && this.mayMove(self))) {
      this.moveOn();
      return IDLE_COMMAND;
    }
    const hidden = this.hiddenTicks * TICK_SECONDS;
    const watched =
      underAim(target, now.peek) && hidden < this.rest + (this.def.peek?.patience ?? 0);
    if (
      there &&
      hidden >= this.rest &&
      !watched &&
      !self.gunSpent &&
      self.mainGunReload >= LOADED
    ) {
      this.comeOut(self);
    }
    // Shoulder to the wall, gun toward the corner.
    const along = now.hide.add(now.edge.along.scale(LOOK_DISTANCE));
    return { ...stepTo(self, now.hide, target, 1), aimPoint: along };
  }

  /** Round his corner again; or on to the next cover; or off to another if you must know this one by now. */
  private comeOut(self: VehicleView): void {
    // On his way he shoots a turn or two from each cover; on his team's ground he stays a while.
    const there = this.atGround(self);
    const { turns = 0, turnsOnTheWay = 0 } = this.def.peek ?? {};
    const known = this.turns >= (there ? turns : turnsOnTheWay);
    if (known && this.mayMove(self)) {
      this.moveOn();
      this.shifting = there;
      return;
    }
    this.enter('peek');
  }

  /** Slices the pie: sideways, gun up, stopping the moment he sees you, so you see no more of him than that. */
  private peek(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): VehicleCommand {
    this.corner = this.corner && this.refit(this.corner, target, world);
    const { corner } = this;
    if (seen && this.inRange(self, target)) {
      this.enter('engage');
      return this.engage(self, target, world, seen);
    }
    if (corner === undefined || inFire(world, corner.peek)) {
      // You have come round it, or it is burning: no waiting for anyone.
      this.moveOn();
      this.shifting = true;
      return IDLE_COMMAND;
    }
    const out = self.transform.position.distanceTo(corner.peek) <= STEP_ARRIVE;
    if (out || this.modeTicks * TICK_SECONDS >= STEP_TIME) {
      // Out, and nothing to see from here: another place, once the other team covers him (P2c).
      if (this.mayMove(self)) {
        this.moveOn();
        this.shifting = true;
      } else {
        this.duck(self);
      }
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
    this.holding = onTarget && !this.allyInLine && this.inBurst(onTarget);
    return { aimPoint, firePrimary: this.holding };
  }

  /** Trigger discipline: a burst, a breath, the next. Counted from when he is on target. */
  private inBurst(onTarget: boolean): boolean {
    const { burst } = this.def.gun;
    if (burst === undefined) {
      return true;
    }
    this.burstTicks = onTarget ? this.burstTicks + 1 : 0;
    return (this.burstTicks * TICK_SECONDS) % (burst.on + burst.off) < burst.on;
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
  path: readonly Vec2[],
  dashing: boolean,
): VehicleCommand {
  const { position, heading } = self.transform;
  let move = Vec2.ZERO;
  if (step.status === 'driving' && step.toward !== undefined) {
    move = step.toward
      .sub(position)
      .normalize()
      .add(elbowRoom(self, world, squad));
    // The next waypoint he can get to; the point he steers for is a step ahead, maybe inside a hull.
    const goal = path.find((point) => !underHull(world, point)) ?? step.toward;
    move = roundHulls(self, world, move, goal);
  } else if (step.status === 'unsticking') {
    move = Vec2.fromHeading(heading + Math.PI - (step.turn * Math.PI) / 4);
  }
  if (move.length() < 0.1) {
    return IDLE_COMMAND;
  }
  const way = move.normalize();
  const aimPoint = position.add(way.scale(LOOK_DISTANCE));
  // Some walk slower than others; for cover, everyone runs flat out (P2b).
  const pace = dashing ? 1 : Math.min(1, vary(self.id));
  return { ...IDLE_COMMAND, move: way.scale(pace), aimPoint };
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
  const strength = push.length();
  return strength > ELBOW_PUSH ? push.scale(ELBOW_PUSH / strength) : push;
}

/**
 * `way` led round any vehicle right beside him (it won't feel him, and may
 * turn): along its side rather than into it, and a little away. With the hull
 * between him and `goal` he goes round the end he is already nearer: simply
 * sliding would bring him to the point closest to the goal and hold him there.
 */
function roundHulls(self: VehicleView, world: SimQueries, way: Vec2, goal: Vec2): Vec2 {
  const at = self.transform.position;
  let led = way;
  for (const { def, transform } of world.vehicles()) {
    if (def.infantry !== undefined) {
      continue;
    }
    const nearest = closestPointOnHull(def.hull, transform, at);
    const gap = nearest.distanceTo(at);
    if (gap >= HULL_ROOM) {
      continue;
    }
    const center = transform.position;
    const away = (gap > 1e-6 ? at.sub(nearest) : at.sub(center)).normalize();
    const into = led.dot(away);
    if (into < 0) {
      const onward = goal.sub(center);
      const beyond = onward.dot(away) < 0;
      const offset = at.sub(center);
      const right = Vec2.fromHeading(away.heading() + Math.PI / 2);
      const nearRight = offset.x * onward.z - offset.z * onward.x;
      const turn = right.x * onward.z - right.z * onward.x;
      led = beyond
        ? right.scale(nearRight * turn >= 0 ? 1 : -1)
        : slideAlong(led.sub(away.scale(into)), goal.sub(at), away);
    }
    led = led.add(away.scale(1 - gap / HULL_ROOM));
  }
  return led;
}

/**
 * Along a hull's side: the way he was going, less what led into it. Headed
 * nearly straight in, little is left and its side flips tick to tick (a soak
 * run held a man by a parked tank for 10 s, P2b): then the side `toward` lies.
 */
function slideAlong(slide: Vec2, toward: Vec2, away: Vec2): Vec2 {
  if (slide.length() >= LEAST_SLIDE) {
    return slide.normalize();
  }
  const side = toward.sub(away.scale(toward.dot(away)));
  const right = Vec2.fromHeading(away.heading() + Math.PI / 2);
  return side.length() > 1e-6 ? side.normalize() : right;
}

/** A tank is standing on or right by `place`: nobody can stand there. */
function underHull(world: SimQueries, place: Vec2): boolean {
  return world
    .vehicles()
    .some(
      ({ def, transform }) =>
        def.infantry === undefined &&
        closestPointOnHull(def.hull, transform, place).distanceTo(place) < STANDING_ROOM,
    );
}

/**
 * On foot out of the way of a vehicle; undefined if none needs it. A friendly
 * one he clears early, so it needn't stop. From an enemy at speed walking is
 * no use: he jumps, or not (`runOver.ts`).
 */
function stepAside(
  self: VehicleView,
  world: SimQueries,
  within: number,
  passing: boolean,
): Vec2 | undefined {
  for (const vehicle of world.vehicles()) {
    if (vehicle.def.infantry !== undefined) {
      continue;
    }
    const speed = vehicle.linearVelocity.length();
    const moving = speed >= CREEP.from;
    const way = moving ? vehicle.linearVelocity.heading() : vehicle.transform.heading;
    const friend = vehicle.faction === self.faction;
    // In front of a parked one he doesn't stay, but he may walk by.
    const matters = friend ? moving || !passing : moving && speed <= CREEP.to;
    const aside = matters && inLane(vehicle, self, way, moving ? within : FRIEND_ROOM);
    if (aside) {
      return aside;
    }
  }
  return undefined;
}
