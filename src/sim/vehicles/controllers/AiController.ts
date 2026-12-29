import type { AiDef } from '../../ai/AiDef';
import { chooseCoverSpot } from '../../ai/CoverSpots';
import { chooseFiringSpot } from '../../ai/FiringSpots';
import { mindSoldiers } from '../../ai/mindSoldiers';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { Rally } from '../../ai/Rally';
import { allyInLineOfFire, canSee, leadPoint, nearestHostile, onlyClear } from '../../ai/gunnery';
import { pinnedFrom } from '../../ai/pinnedFrom';
import { allyBefore, SmokeWatch } from '../../ai/SmokeWatch';
import { angleDelta, wrapAngle } from '../../core/angles';
import { clamp } from '../../core/scalar';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { AiDebug, AiState, EnemyController } from './AiDebug';
import type { ControllerContext } from './Controller';

/** How far ahead of the hull the gun aims while driving (u): past any turret's `minAimDistance`. */
const STOW_DISTANCE = 10;

/** A turret that turned less than this in a tick (rad) isn't turning. */
const STILL = 1e-4;

/** Ready to fire, allowing for float error in the reload's progress. */
const LOADED = 1 - 1e-6;

/**
 * Drives an enemy tank (architecture.md §4, M4 plan): Advance to a firing
 * spot, Engage from it, perhaps take Cover while it reloads (M7-2b1b),
 * Reposition when the spot stops working; Blind while smoke hides the target (P69). It only returns
 * a `VehicleCommand`, exactly like the player's controller, so it drives,
 * aims and fires under the same rules as the player.
 *
 * Deterministic: decisions depend only on the tick, the world and its own
 * state, never on wall-clock time or `Math.random()`.
 */
export class AiController implements EnemyController {
  private mode: AiState = 'advance';
  private spot: Vec2 | undefined;
  /** Between fights: after the nearest player of its side (allies). */
  private readonly rally = new Rally();
  private readonly follower: PathFollower;
  private ticksWithoutSight = 0;
  /** Ticks since it last saw its target, whatever it is doing. */
  private ticksHidden = 0;
  /** Holding the trigger last tick (a windup may be running). */
  private holding = false;
  private needsSpot = true;
  private allyInLine = false;
  private readonly smoke = new SmokeWatch();
  /** Blind: it has somewhere to hide, or is there. */
  private hasCover = false;
  private wasLoaded = true;
  /** Ticks the turret has been off target without turning. */
  private gunBlockedTicks = 0;
  private lastTurretHeading: number | undefined;
  /** On its way round a target an ally has pinned; kept until it next stops to fight. */
  private flanking = false;
  /** Taking cover: ticks since it left its spot, and since it got there. */
  private coverTicks = 0;
  private hiddenTicks = 0;
  /** Backing into cover, so its front armor stays toward the target. */
  private backward = false;
  /** Where it last fired from before taking cover: the way back out, nose first. */
  private firedFrom: Vec2 | undefined;
  /** Coming out of cover: it stops as soon as it sees the target, showing no more of itself than that. */
  private peeking = false;

  constructor(private readonly def: AiDef) {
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

  decide(context: ControllerContext): VehicleCommand {
    return mindSoldiers(this.choose(context), context.vehicle, context.world);
  }

  private choose({ tick, vehicle, world }: ControllerContext): VehicleCommand {
    const target = nearestHostile(world, vehicle);
    if (target === undefined) {
      this.mode = 'idle';
      const step = this.rally.step(tick, vehicle, world, this.follower, () =>
        onlyClear(world, vehicle, 1),
      );
      return step === undefined ? IDLE_COMMAND : this.drive(vehicle, step);
    }
    this.rally.reset();
    if (this.mode === 'idle') {
      this.mode = 'advance';
      this.needsSpot = true;
    }
    const justFired = this.wasLoaded && vehicle.mainGunReload < LOADED;
    this.wasLoaded = vehicle.mainGunReload >= LOADED;
    const { maxRange } = this.def.engage;
    const seen = canSee(world, vehicle, target);
    this.ticksHidden = seen ? 0 : this.ticksHidden + 1;
    this.smoke.update(world, vehicle, target, seen);
    const distance = vehicle.transform.position.distanceTo(target.transform.position);
    // In hiding it stays put until the smoke is gone, though a wall now hides the target as well.
    const waiting =
      this.mode === 'blind' &&
      this.hasCover &&
      !seen &&
      this.smoke.stillThere(world, vehicle, target);
    if ((this.smoke.blind || waiting) && distance <= maxRange) {
      return this.fightBlind(vehicle, target, world, tick);
    }
    if (this.mode === 'blind') {
      this.mode = 'advance';
      this.needsSpot = true;
      this.follower.stop();
    }
    if (this.mode === 'reposition') {
      return this.reposition(vehicle, target, world, tick);
    }
    if (this.mode === 'engage' && justFired) {
      this.maybeTakeCover(vehicle, target, world, tick);
    }
    if (this.mode === 'cover') {
      return this.takeCover(vehicle, target, world, tick);
    }
    if (this.mode === 'engage') {
      return this.engage(vehicle, target, world);
    }
    return this.advance(vehicle, target, world, tick);
  }

  private advance(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    const { standWithin } = this.def.engage;
    const distance = self.transform.position.distanceTo(target.transform.position);
    if (distance <= standWithin && canSee(world, self, target)) {
      this.startEngage();
      return this.engage(self, target, world);
    }
    if (this.peeking && distance <= this.def.engage.maxRange && canSee(world, self, target)) {
      this.startEngage();
      return this.engage(self, target, world);
    }
    const replanTicks = Math.round(this.def.engage.replanInterval / TICK_SECONDS);
    // Staggered by id, so several enemies don't all plan on the same tick (plan D3).
    const due = (tick + self.id * 7) % replanTicks === 0;
    if (due && this.shouldStartFlanking(self, target, world)) {
      this.needsSpot = true;
    }
    if (this.needsSpot || (due && !this.spotStillGood(self, target, world))) {
      this.pickSpot(self, target, world, false);
    } else if (due) {
      this.planPath(self, target, world);
    }
    const step = this.follower.update(self.transform, () => onlyClear(world, self, 1));
    if (step.status === 'replan') {
      this.planPath(self, target, world);
    }
    if (step.status === 'gave-up') {
      this.startReposition();
    }
    if (step.status === 'arrived' || (this.spot === undefined && this.inRange(self, target))) {
      if (canSee(world, self, target)) {
        this.startEngage();
      } else {
        this.startReposition();
      }
    }
    if (step.status === 'idle' && this.spot !== undefined) {
      this.withoutRoute(self, target, world, due);
    }
    const shot = this.breach(self, target, world) ?? this.shootOnTheMove(self, target, world);
    return { ...this.drive(self, step), ...shot };
  }

  /** True once, when an ally pins the target while this tank is still on its way: it goes round. */
  private shouldStartFlanking(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    if (this.flanking || this.pinner(self, target, world) === undefined) {
      return false;
    }
    this.flanking = true;
    return true;
  }

  private pinner(self: VehicleView, target: VehicleView, world: SimQueries): Vec2 | undefined {
    const { flank, maxRange } = this.def.engage;
    return flank.penalty === 0 ? undefined : pinnedFrom(world, self, target, maxRange);
  }

  /** After a shot: roll whether to hide while reloading, if there is somewhere to. */
  private maybeTakeCover(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): void {
    const { hide } = this.def.engage;
    if (hide.chance <= 0 || roll(self.id, tick) >= hide.chance) {
      return;
    }
    const spot = chooseCoverSpot(world, self, target, hide);
    if (spot === undefined) {
      return;
    }
    this.firedFrom = self.transform.position;
    this.mode = 'cover';
    this.coverTicks = 0;
    this.hiddenTicks = 0;
    this.headForCover(self, spot, world);
  }

  /** Sets off for a hidden spot, in reverse if it lies behind. */
  private headForCover(self: VehicleView, spot: Vec2, world: SimQueries): void {
    const { position, heading } = self.transform;
    const path = world.findPath(position, spot, self.id) ?? [];
    const first = path[0] ?? spot;
    this.spot = spot;
    this.backward = Math.abs(angleDelta(heading, first.sub(position).heading())) > Math.PI / 2;
    this.follower.stop();
    this.follower.setPath(path, position, false);
  }

  /**
   * Drive behind cover, wait there for the reload, come out again (M7-2b1b).
   * Still fights whenever it can see the target. `maxTime` ends it whatever
   * happens, so a tank can't hide for good.
   */
  private takeCover(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    const { hide } = this.def.engage;
    this.coverTicks++;
    const step = this.followToCover(self, world);
    const there = step.status === 'arrived' || step.status === 'idle';
    this.hiddenTicks = there ? this.hiddenTicks + 1 : 0;
    const waited = this.hiddenTicks * TICK_SECONDS >= hide.lingerTime && this.wasLoaded;
    const found = there && canSee(world, self, target);
    const failed = step.status === 'gave-up' || step.status === 'replan';
    if (waited || found || failed || this.coverTicks * TICK_SECONDS >= hide.maxTime) {
      this.mode = 'advance';
      this.needsSpot = true;
      this.follower.stop();
      if (waited) {
        this.comeOut(self, target, world);
      }
      return this.advance(self, target, world, tick);
    }
    return { ...this.drive(self, step), ...this.shootOnTheMove(self, target, world) };
  }

  /** Back round the same corner to where it fired from, if that still sees the target. */
  private comeOut(self: VehicleView, target: VehicleView, world: SimQueries): void {
    this.spot = this.firedFrom;
    if (this.spotStillGood(self, target, world)) {
      this.needsSpot = false;
      this.peeking = true;
      this.planPath(self, target, world);
    }
  }

  /** Follows the path to cover, in reverse when it lies behind: the same steering, as if facing backward. */
  private followToCover(self: VehicleView, world: SimQueries): FollowStep {
    if (!this.backward) {
      return this.follower.update(self.transform, () => onlyClear(world, self, 1));
    }
    const { position, heading } = self.transform;
    const step = this.follower.update({ position, heading: wrapAngle(heading + Math.PI) }, () =>
      onlyClear(world, self, -1),
    );
    return { ...step, throttle: -step.throttle };
  }

  /**
   * Fights on the way to its spot (M7-2): before, an insurgent in plain view
   * never fired until it had parked, and died first. Empty when it can't see
   * or reach the target: then the gun points straight ahead.
   */
  private shootOnTheMove(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
  ): Partial<VehicleCommand> {
    const { fireOnMove, maxRange } = this.def.engage;
    const distance = self.transform.position.distanceTo(target.transform.position);
    if (!fireOnMove || distance > maxRange || !canSee(world, self, target)) {
      this.holding = false;
      this.allyInLine = false;
      return {};
    }
    return this.aimAndFire(self, target, world, true);
  }

  /**
   * A spot but no route to it: it is already about there (the same nav cell),
   * or the spot can't be reached. Fight from here if it can, else pick another
   * spot at the next planning tick. It used to wait for a route that never
   * came, frozen until the target moved (M7-4a, found by a soak run).
   */
  private withoutRoute(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    due: boolean,
  ): void {
    const distance = self.transform.position.distanceTo(target.transform.position);
    if (distance <= this.def.engage.maxRange && canSee(world, self, target)) {
      this.startEngage();
    } else if (due) {
      this.startReposition();
    }
  }

  /**
   * Stop, turn the front armor toward the target, track it with the turret,
   * fire when aligned and in sight (plan D9). Leaves when sight is lost for a
   * while, when the target gets behind it, or when it drifts out of range (D10).
   */
  private engage(self: VehicleView, target: VehicleView, world: SimQueries): VehicleCommand {
    const { engage } = this.def;
    const seen = canSee(world, self, target);
    this.ticksWithoutSight = seen ? 0 : this.ticksWithoutSight + 1;
    const toTarget = target.transform.position.sub(self.transform.position);
    const offNose = angleDelta(self.transform.heading, toTarget.heading());
    const distance = toTarget.length();
    const lostSight = this.ticksWithoutSight * TICK_SECONDS >= engage.lostSightTime;
    const behind = Math.abs(offNose) > engage.behindAngle && distance < engage.behindDistance;
    const gunBlocked = this.gunBlocked(self, target, seen);
    if (lostSight || behind || gunBlocked || distance > engage.maxRange) {
      this.startReposition();
      return IDLE_COMMAND;
    }
    const turn = this.turnToward(offNose);
    const throttle = seen ? this.pushThrottle(self, world, offNose, distance) : 0;
    const shot = this.breach(self, target, world) ?? this.aimAndFire(self, target, world, seen);
    return { ...IDLE_COMMAND, throttle, turn, ...shot };
  }

  /** Turns the hull's front toward something `offNose` (rad) away, once it is far enough off. */
  private turnToward(offNose: number): number {
    return Math.abs(offNose) > this.def.engage.hullTolerance
      ? clamp(offNose / this.def.driving.fullTurnAngle, -1, 1)
      : 0;
  }

  /**
   * The barrel is against a pillar on its way round to the target: barrels are
   * solid, and the turret only ever tries the short way. Parked, it would stay
   * like that for good (M7-2b1b, found by a soak run), so it has to move.
   */
  private gunBlocked(self: VehicleView, target: VehicleView, seen: boolean): boolean {
    const { heading } = self.turret;
    const still =
      this.lastTurretHeading !== undefined &&
      Math.abs(angleDelta(this.lastTurretHeading, heading)) < STILL;
    this.lastTurretHeading = heading;
    const toAim = leadPoint(self, target, this.def.engage.aimLead)
      .sub(self.turretPivot())
      .heading();
    const offTarget =
      Math.abs(angleDelta(heading, toAim)) >
      this.def.engage.turretTolerance * this.def.engage.holdSlack;
    this.gunBlockedTicks = seen && still && offTarget ? this.gunBlockedTicks + 1 : 0;
    return this.gunBlockedTicks * TICK_SECONDS >= this.def.engage.gunBlockedTime;
  }

  /**
   * Straight at the target while the way is clear (M7-2b1b). It needs no path:
   * anything ahead, an ally included, and it stands and fights where it is.
   */
  private pushThrottle(
    self: VehicleView,
    world: SimQueries,
    offNose: number,
    distance: number,
  ): number {
    const { push, hullTolerance } = this.def.engage;
    if (push.closeTo === 0 || distance <= push.closeTo || Math.abs(offNose) > hullTolerance) {
      return 0;
    }
    const { position, heading } = self.transform;
    const { length, width } = self.def.hull;
    const ahead = position.add(Vec2.fromHeading(heading).scale(length / 2 + push.clearAhead));
    return world.firstHitPoint(position, ahead, width / 2, self.id) === undefined ? 1 : 0;
  }

  /**
   * Shoots away the crate, wreck or barricade the target hides behind, while
   * it drives round to see it (Brendan, 2026-12-29). Undefined when there is
   * nothing to break, or its gun breaks nothing. Never while it hides itself,
   * or it would shoot its own cover.
   */
  private breach(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
  ): Partial<VehicleCommand> | undefined {
    const { breach, maxRange, turretTolerance, holdSlack, allyCheckRadius } = this.def.engage;
    const aimPoint = target.transform.position;
    const pivot = self.turretPivot();
    if (
      breach === undefined ||
      this.ticksHidden * TICK_SECONDS < breach.after ||
      pivot.distanceTo(aimPoint) > maxRange ||
      Object.values(self.def.loadout)[0]?.breaksCover !== true
    ) {
      return undefined;
    }
    const cover = world.breakableCover(pivot, self, target);
    if (cover === undefined || cover.distanceTo(aimPoint) > breach.within) {
      return undefined;
    }
    const error = angleDelta(self.turret.heading, aimPoint.sub(pivot).heading());
    const onTarget = Math.abs(error) <= turretTolerance * (this.holding ? holdSlack : 1);
    this.allyInLine = onTarget && allyBefore(world, self, cover, allyCheckRadius);
    this.holding = onTarget && !this.allyInLine;
    return { aimPoint, firePrimary: this.holding, fireSecondary: false };
  }

  /** Track the target with the turret; hold the trigger while on target, in sight and clear of allies. */
  private aimAndFire(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): Pick<VehicleCommand, 'aimPoint' | 'firePrimary' | 'fireSecondary'> {
    const { engage } = this.def;
    const aimPoint = leadPoint(self, target, this.def.engage.aimLead);
    const pivot = self.turretPivot();
    const aimError = angleDelta(self.turret.heading, aimPoint.sub(pivot).heading());
    // Once holding (winding up), small aim drift while tracking doesn't cancel the shot.
    const tolerance = engage.turretTolerance * (this.holding ? engage.holdSlack : 1);
    const onTarget = seen && Math.abs(aimError) <= tolerance;
    // Checked every tick, so an ally driving into the line mid-windup cancels the shot (D13).
    this.allyInLine = onTarget && allyInLineOfFire(world, self, target, engage.allyCheckRadius);
    const fire = onTarget && !this.allyInLine;
    this.holding = fire;
    // Every gun it has: a heavy tank's machine gun follows the same turret (M7-2b).
    return { aimPoint, firePrimary: fire, fireSecondary: fire };
  }

  /**
   * Smoke hides the target (P69, Brendan: they drove into it without
   * shooting, and died there). Never follows it in. A light tank backs behind
   * cover; a heavy, or one with no cover near, stands and shells where the
   * target last was. Hit meanwhile, either shoots back.
   */
  private fightBlind(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    const { smoke, hide } = this.def.engage;
    if (this.mode !== 'blind') {
      this.mode = 'blind';
      this.holding = false;
      this.spot = undefined;
      const spot = smoke.hides ? chooseCoverSpot(world, self, target, hide, true) : undefined;
      if (spot !== undefined) {
        this.headForCover(self, spot, world);
      }
      this.hasCover = spot !== undefined;
    }
    const gun = this.fireBlind(self, world, tick);
    const step = this.hasCover ? this.followToCover(self, world) : undefined;
    if (step?.status === 'gave-up' || step?.status === 'replan') {
      this.hasCover = false;
    }
    if (step?.status === 'driving' || step?.status === 'unsticking') {
      return { ...this.drive(self, step), ...gun };
    }
    const offNose =
      gun.aimPoint === undefined
        ? 0
        : angleDelta(self.transform.heading, gun.aimPoint.sub(self.transform.position).heading());
    return { ...IDLE_COMMAND, ...gun, turn: this.turnToward(offNose) };
  }

  /** Aims where the target last was; fires there unless it is in hiding and nothing has hit it lately. */
  private fireBlind(
    self: VehicleView,
    world: SimQueries,
    tick: number,
  ): Pick<VehicleCommand, 'aimPoint' | 'firePrimary' | 'fireSecondary'> {
    const { smoke, turretTolerance, holdSlack, allyCheckRadius } = this.def.engage;
    const aimPoint = this.smoke.aimPoint(self, smoke.scatter, tick);
    if (aimPoint === undefined) {
      return { aimPoint, firePrimary: false, fireSecondary: false };
    }
    const error = angleDelta(self.turret.heading, aimPoint.sub(self.turretPivot()).heading());
    const onTarget =
      (!this.hasCover || this.smoke.hitWithin(smoke.answerFor)) &&
      Math.abs(error) <= turretTolerance * (this.holding ? holdSlack : 1);
    this.allyInLine = onTarget && allyBefore(world, self, aimPoint, allyCheckRadius);
    const fire = onTarget && !this.allyInLine;
    this.holding = fire;
    return { aimPoint, firePrimary: fire, fireSecondary: fire };
  }

  private reposition(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    this.pickSpot(self, target, world, true);
    this.mode = 'advance';
    return this.advance(self, target, world, tick);
  }

  private pickSpot(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    repositioning: boolean,
  ): void {
    const pinnedAt = this.pinner(self, target, world);
    this.flanking = pinnedAt !== undefined;
    this.peeking = false;
    this.spot = chooseFiringSpot(world, self, target, this.def.engage, {
      repositioning,
      preferCover: this.def.engage.hide.chance > 0,
      pinnedFrom: pinnedAt,
    });
    this.needsSpot = false;
    // No spot with sight from here: close in on the target itself; `inRange` takes over.
    const goal = this.spot ?? target.transform.position;
    this.follower.setPath(this.routeTo(goal, self, target, world), self.transform.position, false);
  }

  /** A fresh way to the same goal. */
  private planPath(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const goal = this.spot ?? this.follower.remaining.at(-1);
    if (goal === undefined) {
      return;
    }
    const path = this.routeTo(goal, self, target, world);
    this.follower.setPath(path, self.transform.position, true);
  }

  /** Behind cover where it can, if it is the kind that cares. */
  private routeTo(
    goal: Vec2,
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
  ): readonly Vec2[] {
    const def = this.def.engage.stealth;
    const stealth = def && { watcher: target.transform.position, def };
    return world.findPath(self.transform.position, goal, self.id, stealth) ?? [];
  }

  /** A spot stays good while it still has sight of the target and is within the rings. */
  private spotStillGood(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    if (this.spot === undefined) {
      return false;
    }
    const { rings } = this.def.engage;
    const distance = this.spot.distanceTo(target.transform.position);
    const inRings = distance >= Math.min(...rings) - 2 && distance <= Math.max(...rings) + 2;
    const sight = { viewer: self.id, target: target.id };
    return inRings && world.lineOfSight(this.spot, target.transform.position, sight);
  }

  private inRange(self: VehicleView, target: VehicleView): boolean {
    const distance = self.transform.position.distanceTo(target.transform.position);
    return distance <= Math.max(...this.def.engage.rings);
  }

  private startEngage(): void {
    this.mode = 'engage';
    this.flanking = false;
    this.peeking = false;
    this.gunBlockedTicks = 0;
    this.lastTurretHeading = undefined;
    this.follower.stop();
    this.ticksWithoutSight = 0;
  }

  private startReposition(): void {
    this.mode = 'reposition';
    this.holding = false;
    this.allyInLine = false;
  }

  /**
   * Driving with nobody to shoot, the gun points straight ahead over the hull
   * (T-108), so it turns with the tank. It used to point at the next bit of
   * the path, which could swing a heavy's long barrel the short way round into
   * a pillar and wedge the whole tank there (M7-2b, found by a soak run).
   */
  private drive(self: VehicleView, step: FollowStep): VehicleCommand {
    const { position, heading } = self.transform;
    const aimPoint = position.add(Vec2.fromHeading(heading).scale(STOW_DISTANCE));
    return { ...IDLE_COMMAND, throttle: step.throttle, turn: step.turn, aimPoint };
  }
}

/**
 * A deterministic 0 … 1 from a tank and a tick (no `Math.random` in the sim,
 * and controllers get no `Rng`): an integer hash, the same every replay.
 */
function roll(id: number, tick: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(tick, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
