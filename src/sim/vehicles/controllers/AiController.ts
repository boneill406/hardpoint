import type { AiDef } from '../../ai/AiDef';
import { chooseCoverSpot } from '../../ai/CoverSpots';
import { chooseFiringSpot } from '../../ai/FiringSpots';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { pinnedFrom } from '../../ai/pinnedFrom';
import { angleDelta, wrapAngle } from '../../core/angles';
import { clamp } from '../../core/scalar';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { Controller, ControllerContext } from './Controller';

/** How far ahead of the hull the gun aims while driving (u): past any turret's `minAimDistance`. */
const STOW_DISTANCE = 10;

/** Stuck, it needs this much room beyond an end of its hull to move off that way (u). */
const END_ROOM = 0.3;

/** A turret that turned less than this in a tick (rad) isn't turning. */
const STILL = 1e-4;

/** Ready to fire, allowing for float error in the reload's progress. */
const LOADED = 1 - 1e-6;

/** GDD §5 behavior states, plus `idle` when there is nobody to fight. */
export type AiState = 'advance' | 'engage' | 'cover' | 'reposition' | 'idle';

/** What the `?ai=on` view draws. Read-only; nothing in the sim reads it. */
export interface AiDebug {
  readonly state: AiState;
  readonly spot: Vec2 | undefined;
  readonly path: readonly Vec2[];
  /** Engaging and on target, but holding fire because an ally is in the line of fire (M4-6). */
  readonly allyInLine: boolean;
}

/**
 * Drives an enemy tank (architecture.md §4, M4 plan): Advance to a firing
 * spot, Engage from it, perhaps take Cover while it reloads (M7-2b1b),
 * Reposition when the spot stops working. It only returns
 * a `VehicleCommand`, exactly like the player's controller, so it drives,
 * aims and fires under the same rules as the player.
 *
 * Deterministic: decisions depend only on the tick, the world and its own
 * state, never on wall-clock time or `Math.random()`.
 */
export class AiController implements Controller {
  private mode: AiState = 'advance';
  private spot: Vec2 | undefined;
  private readonly follower: PathFollower;
  private ticksWithoutSight = 0;
  /** Holding the trigger last tick (a windup may be running). */
  private holding = false;
  private needsSpot = true;
  private allyInLine = false;
  /** Where it last aimed at the target while it could see it (blind fire into smoke). */
  private lastSeen: Vec2 | undefined;
  private sawTarget = false;
  /** Ticks of blind fire left. */
  private blindTicks = 0;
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

  decide({ tick, vehicle, world }: ControllerContext): VehicleCommand {
    const target = nearestHostile(world, vehicle);
    if (target === undefined) {
      this.mode = 'idle';
      return IDLE_COMMAND;
    }
    if (this.mode === 'idle') {
      this.mode = 'advance';
      this.needsSpot = true;
    }
    const justFired = this.wasLoaded && vehicle.mainGunReload < LOADED;
    this.wasLoaded = vehicle.mainGunReload >= LOADED;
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
      return this.engage(vehicle, target, world, tick);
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
    if (distance <= standWithin && this.canSee(self, target, world)) {
      this.startEngage();
      return this.engage(self, target, world, tick);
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
      this.planPath(self, world, true);
    }
    const step = this.follower.update(self.transform, () => onlyClear(world, self, 1));
    if (step.status === 'replan') {
      this.planPath(self, world, true);
    }
    if (step.status === 'gave-up') {
      this.startReposition();
    }
    if (step.status === 'arrived' || (this.spot === undefined && this.inRange(self, target))) {
      if (this.canSee(self, target, world)) {
        this.startEngage();
      } else {
        this.startReposition();
      }
    }
    if (step.status === 'idle' && this.spot !== undefined) {
      this.withoutRoute(self, target, world, due);
    }
    return { ...this.drive(self, step), ...this.shootOnTheMove(self, target, world) };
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
    const { position, heading } = self.transform;
    const path = world.findPath(position, spot, self.id) ?? [];
    const first = path[0] ?? spot;
    this.mode = 'cover';
    this.spot = spot;
    this.coverTicks = 0;
    this.hiddenTicks = 0;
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
    const found = there && this.canSee(self, target, world);
    const failed = step.status === 'gave-up' || step.status === 'replan';
    if (waited || found || failed || this.coverTicks * TICK_SECONDS >= hide.maxTime) {
      this.mode = 'advance';
      this.needsSpot = true;
      this.follower.stop();
      return this.advance(self, target, world, tick);
    }
    return { ...this.drive(self, step), ...this.shootOnTheMove(self, target, world) };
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
    if (!fireOnMove || distance > maxRange || !this.canSee(self, target, world)) {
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
    if (distance <= this.def.engage.maxRange && this.canSee(self, target, world)) {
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
  private engage(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    const { engage } = this.def;
    const seen = this.canSee(self, target, world);
    this.updateBlindFire(self, target, world, seen, tick);
    if (this.blindTicks > 0) {
      return this.fireBlind(self, world, tick);
    }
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
    const turn =
      Math.abs(offNose) > engage.hullTolerance
        ? clamp(offNose / this.def.driving.fullTurnAngle, -1, 1)
        : 0;
    const throttle = seen ? this.pushThrottle(self, world, offNose, distance) : 0;
    return { ...IDLE_COMMAND, throttle, turn, ...this.aimAndFire(self, target, world, seen) };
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
    const toAim = this.aimPoint(self, target).sub(self.turretPivot()).heading();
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

  /** Track the target with the turret; hold the trigger while on target, in sight and clear of allies. */
  private aimAndFire(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): Pick<VehicleCommand, 'aimPoint' | 'firePrimary' | 'fireSecondary'> {
    const { engage } = this.def;
    const aimPoint = this.aimPoint(self, target);
    const pivot = self.turretPivot();
    const aimError = angleDelta(self.turret.heading, aimPoint.sub(pivot).heading());
    // Once holding (winding up), small aim drift while tracking doesn't cancel the shot.
    const tolerance = engage.turretTolerance * (this.holding ? engage.holdSlack : 1);
    const onTarget = seen && Math.abs(aimError) <= tolerance;
    // Checked every tick, so an ally driving into the line mid-windup cancels the shot (D13).
    this.allyInLine = onTarget && this.allyInLineOfFire(self, target, world);
    const fire = onTarget && !this.allyInLine;
    this.holding = fire;
    if (seen) {
      this.lastSeen = aimPoint;
    }
    // Every gun it has: a heavy tank's machine gun follows the same turret (M7-2b).
    return { aimPoint, firePrimary: fire, fireSecondary: fire };
  }

  /**
   * The moment smoke (and only smoke) hides the target, roll once whether to
   * fire blind at where it last saw it (Brendan: "sometimes"). Seeing it
   * again ends blind fire.
   */
  private updateBlindFire(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
    tick: number,
  ): void {
    const justLost = this.sawTarget && !seen;
    this.sawTarget = seen;
    if (seen) {
      this.blindTicks = 0;
      return;
    }
    if (this.blindTicks > 0) {
      this.blindTicks--;
      return;
    }
    const { blindFire } = this.def.engage;
    if (!justLost || this.lastSeen === undefined || blindFire.chance <= 0) {
      return;
    }
    const sight = { viewer: self.id, target: target.id, throughSmoke: true };
    const onlySmoke = world.lineOfSight(self.turretPivot(), target.transform.position, sight);
    if (onlySmoke && roll(self.id, tick) < blindFire.chance) {
      this.blindTicks = Math.round(blindFire.seconds / TICK_SECONDS);
    }
  }

  /** Shooting into smoke at where the target was, the aim wandering side to side. */
  private fireBlind(self: VehicleView, world: SimQueries, tick: number): VehicleCommand {
    const lastSeen = this.lastSeen ?? self.transform.position;
    const pivot = self.turretPivot();
    const across = Vec2.fromHeading(lastSeen.sub(pivot).heading() + Math.PI / 2);
    // About one sweep a second, out of step between tanks.
    const wander = Math.sin(tick * 0.1 + self.id * 1.7) * this.def.engage.blindFire.scatter;
    const aimPoint = lastSeen.add(across.scale(wander));
    const aimError = angleDelta(self.turret.heading, aimPoint.sub(pivot).heading());
    const { turretTolerance, holdSlack } = this.def.engage;
    const tolerance = turretTolerance * (this.holding ? holdSlack : 1);
    // Blind, it can't see allies in the smoke either; the ally check still uses shot lines.
    this.allyInLine = this.allyInLineAt(self, aimPoint, world);
    const fire = Math.abs(aimError) <= tolerance && !this.allyInLine;
    this.holding = fire;
    return { ...IDLE_COMMAND, aimPoint, firePrimary: fire };
  }

  /**
   * True if the first vehicle a shot along the turret would hit, before reaching
   * the target's distance, is on our side. Friendly fire stays on: an ally that
   * moves in after the shot is fired still gets hit (GDD §5).
   */
  private allyInLineOfFire(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    const pivot = self.turretPivot();
    const reach = pivot.distanceTo(target.transform.position);
    const end = pivot.add(Vec2.fromHeading(self.turret.heading).scale(reach));
    const hit = world.firstVehicleHit(pivot, end, this.def.engage.allyCheckRadius, self.id);
    return hit !== undefined && hit.id !== target.id && hit.faction === self.faction;
  }

  /** The same check toward a point: any ally a shot along the turret would hit before it. */
  private allyInLineAt(self: VehicleView, point: Vec2, world: SimQueries): boolean {
    const pivot = self.turretPivot();
    const end = pivot.add(Vec2.fromHeading(self.turret.heading).scale(pivot.distanceTo(point)));
    const hit = world.firstVehicleHit(pivot, end, this.def.engage.allyCheckRadius, self.id);
    return hit !== undefined && hit.faction === self.faction;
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

  /** Where to aim: the target, led by `aimLead` × its travel during the shell's flight. */
  private aimPoint(self: VehicleView, target: VehicleView): Vec2 {
    const { aimLead } = this.def.engage;
    const position = target.transform.position;
    if (aimLead === 0) {
      return position;
    }
    const weapon = Object.values(self.def.loadout)[0];
    const speed = weapon?.projectile.speed ?? Number.POSITIVE_INFINITY;
    const flight = position.distanceTo(self.turretPivot()) / speed;
    return position.add(target.linearVelocity.scale(flight * aimLead));
  }

  private pickSpot(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    repositioning: boolean,
  ): void {
    const pinnedAt = this.pinner(self, target, world);
    this.flanking = pinnedAt !== undefined;
    this.spot = chooseFiringSpot(world, self, target, this.def.engage, {
      repositioning,
      pinnedFrom: pinnedAt,
    });
    this.needsSpot = false;
    // No spot with sight from here: close in on the target itself; `inRange` takes over.
    const goal = this.spot ?? target.transform.position;
    this.follower.setPath(
      world.findPath(self.transform.position, goal, self.id) ?? [],
      self.transform.position,
      false,
    );
  }

  private planPath(self: VehicleView, world: SimQueries, sameGoal: boolean): void {
    const goal = this.spot ?? this.follower.remaining.at(-1);
    if (goal === undefined) {
      return;
    }
    const path = world.findPath(self.transform.position, goal, self.id) ?? [];
    this.follower.setPath(path, self.transform.position, sameGoal);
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

  private canSee(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    const sight = { viewer: self.id, target: target.id };
    return world.lineOfSight(self.turretPivot(), target.transform.position, sight);
  }

  private startEngage(): void {
    this.mode = 'engage';
    this.flanking = false;
    this.gunBlockedTicks = 0;
    this.lastTurretHeading = undefined;
    this.follower.stop();
    this.ticksWithoutSight = 0;
  }

  private startReposition(): void {
    this.mode = 'reposition';
    this.holding = false;
    this.allyInLine = false;
    this.blindTicks = 0;
    this.sawTarget = false;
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

/** Is there room to move off at this end (1 = front, -1 = back), and something in the way at the other? */
function onlyClear(world: SimQueries, self: VehicleView, end: 1 | -1): boolean {
  const { position, heading } = self.transform;
  const { length, width } = self.def.hull;
  // Narrower than the hull, so brushing along a wall doesn't count as blocked.
  const radius = width * 0.4;
  const blocked = (way: number): boolean => {
    const edge = position.add(
      Vec2.fromHeading(heading).scale(way * (length / 2 + END_ROOM - radius)),
    );
    return world.firstHitPoint(position, edge, radius, self.id) !== undefined;
  };
  return blocked(-end) && !blocked(end);
}

/** The closest living vehicle of another faction. */
function nearestHostile(world: SimQueries, self: VehicleView): VehicleView | undefined {
  let best: VehicleView | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const vehicle of world.vehicles()) {
    if (vehicle.faction === self.faction || vehicle.health.depleted) {
      continue;
    }
    const distance = vehicle.transform.position.distanceTo(self.transform.position);
    if (distance < bestDistance) {
      best = vehicle;
      bestDistance = distance;
    }
  }
  return best;
}
