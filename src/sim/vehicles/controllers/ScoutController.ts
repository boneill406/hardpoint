import { allyInLineOfFire, canSee, leadPoint, nearestHostile, onlyClear } from '../../ai/gunnery';
import { mindSoldiers } from '../../ai/mindSoldiers';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { Rally } from '../../ai/Rally';
import { arcBlocked, rearBlocked } from '../../ai/wheelRoom';
import { allyBefore, SmokeWatch } from '../../ai/SmokeWatch';
import type { ScoutAiDef } from '../../ai/ScoutAiDef';
import { angleDelta, degToRad } from '../../core/angles';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { AiDebug, EnemyController } from './AiDebug';
import type { ControllerContext } from './Controller';

/** With nobody in sight the gun points this far ahead over the hood (u). */
const STOW_DISTANCE = 10;

/**
 * With no way round, it looks for a spot on its circles this far apart, out
 * from straight in. Fine enough for the open sliver of a circle round a tank
 * in a corner: walls and a crate closed every spot 30° apart (soak seed 21).
 */
const RING_STEP = degToRad(15);

/** A spot on its circles at least this far (u) beyond its arrival radius: somewhere to drive to. */
const LEAST_DRIVE = 1;
/** Where on its circles it looks, nearest straight in first, its own way round before the other: 0, +15°, −15° … 180°. */
const RING_OFFSETS = ringOffsets(RING_STEP);

/**
 * Drives the scout (M7-2b3): the opposite of `AiController`, which parks to
 * shoot. It never stops: it picks a point part of the way round its target,
 * drives there, and picks the next, its gun on the target all the while. When
 * cover makes the way round too long, it turns back and circles the other way.
 * When smoke hides its target it charges through instead, firing (P69).
 *
 * Deterministic: decisions depend only on the tick, the world and its own state.
 */
export class ScoutController implements EnemyController {
  private readonly follower: PathFollower;
  /** Between fights: after the nearest player of its side (allies). */
  private readonly rally = new Rally();
  private spot: Vec2 | undefined;
  /** Which way round: 1 = clockwise from above. Set from its id, so a pair splits up. */
  private direction: 1 | -1 | undefined;
  private holding = false;
  private allyInLine = false;
  private idle = false;
  private readonly smoke = new SmokeWatch();
  /** Where it is driving to through the smoke (P69); kept until it gets there or sees the target. */
  private rush: Vec2 | undefined;
  /** Between charges it takes a stretch of its circle, to come again from further off. */
  private charging = true;

  constructor(private readonly def: ScoutAiDef) {
    this.follower = new PathFollower(def.driving, TICK_SECONDS);
  }

  get debug(): AiDebug {
    return {
      state: this.idle ? 'idle' : 'circle',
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
      this.idle = true;
      const step = this.rally.step(
        tick,
        vehicle,
        world,
        this.follower,
        () => onlyClear(world, vehicle, 1),
        this.wayBlocked(vehicle, world),
      );
      return step === undefined ? IDLE_COMMAND : this.stowed(vehicle, step);
    }
    if (this.idle) {
      this.idle = false;
      this.rally.reset();
      this.spot = undefined; // its way round the target, not to the player
    }
    this.watchSmoke(vehicle, target, world);
    return {
      ...this.circle(vehicle, target, world, tick),
      ...this.shoot(vehicle, target, world, tick),
    };
  }

  private watchSmoke(self: VehicleView, target: VehicleView, world: SimQueries): void {
    this.smoke.update(world, self, target, canSee(world, self, target));
    const at = target.transform.position;
    const near = self.transform.position.distanceTo(at) <= this.def.rush.findsWithin;
    if (this.smoke.blind && near) {
      this.smoke.foundAt(at);
    }
    if (!this.smoke.blind) {
      this.rush = undefined;
      this.charging = true;
    }
  }

  private circle(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): VehicleCommand {
    const every = Math.round(this.def.circle.replanInterval / TICK_SECONDS);
    // Staggered by id, like the tanks' planning (M4 plan D3).
    if (this.spot === undefined || (tick + self.id * 7) % every === 0) {
      this.pickPoint(self, target, world);
    }
    let step = this.follow(self, world);
    if (step.status !== 'driving' && step.status !== 'unsticking') {
      if (step.status === 'gave-up') {
        this.turnBack(self);
      }
      if (step.status !== 'replan') {
        this.rush = undefined;
        this.charging = !this.charging;
      }
      this.pickPoint(self, target, world);
      step = this.follow(self, world);
    }
    return this.stowed(self, step);
  }

  /** Driving with the gun straight ahead over the hull. */
  private stowed(self: VehicleView, step: FollowStep): VehicleCommand {
    const { position, heading } = self.transform;
    const aimPoint = position.add(Vec2.fromHeading(heading).scale(STOW_DISTANCE));
    return { ...IDLE_COMMAND, throttle: step.throttle, turn: step.turn, aimPoint };
  }

  private follow(self: VehicleView, world: SimQueries): FollowStep {
    return this.follower.update(
      self.transform,
      () => onlyClear(world, self, 1),
      this.wayBlocked(self, world),
    );
  }

  /** Cover on the arc it is turning on, and room to back up (playtest E14). */
  private wayBlocked(self: VehicleView, world: SimQueries): (turn: number) => boolean {
    const reach = this.def.driving.lookOut?.reach ?? 0;
    return (turn) => arcBlocked(world, self, turn, reach) && !rearBlocked(world, self, reach);
  }

  /** The next point round the target: this way if the road allows, else the other way. */
  private pickPoint(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const through = this.smoke.blind && this.charging ? this.throughSmoke(self, world) : undefined;
    if (through !== undefined) {
      this.setPoint(self, through);
      return;
    }
    const onward = this.pointRound(self, target, world, this.way(self));
    if (onward !== undefined) {
      this.setPoint(self, onward);
      return;
    }
    this.turnBack(self);
    const back = this.pointRound(self, target, world, this.way(self));
    if (back !== undefined) {
      this.setPoint(self, back);
      return;
    }
    // Nowhere round it either way: close in as far as its circles, and look again next time.
    const position = target.transform.position;
    const straightIn = (): { readonly point: Vec2; readonly path: readonly Vec2[] } => ({
      point: position,
      path: world.findPath(self.transform.position, position, self.id) ?? [],
    });
    this.setPoint(self, this.pointOnCircles(self, target, world) ?? straightIn());
  }

  /**
   * The spot on its circles closest to straight in from where it is (the
   * nearest circle first) that it can get to, however far round: nearer the
   * target when it is far off, further out when it is too close. Not the target
   * itself: a scout that drove at a tank wedged in a corner got wedged beside
   * it (soak seed 21).
   */
  private pointOnCircles(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
  ): { readonly point: Vec2; readonly path: readonly Vec2[] } | undefined {
    const radii = [...this.def.circle.radii].sort((a, b) => a - b);
    const here = self.transform.position;
    const center = target.transform.position;
    const bearing = here.sub(center).heading();
    const way = this.way(self);
    for (const offset of RING_OFFSETS) {
      for (const radius of radii) {
        const point = center.add(Vec2.fromHeading(bearing + way * offset).scale(radius));
        // Already on a circle, the spot straight in is where it stands: it would "arrive" at
        // once and choose it again, parked for good (a soak run, 2026-12-18).
        const reached = point.distanceTo(here) <= this.def.driving.arriveRadius + LEAST_DRIVE;
        if (reached || world.navGrid?.isOpenAt(point) !== true) {
          continue;
        }
        const path = world.findPath(here, point, self.id);
        if (path !== undefined && path.length > 0) {
          return { point, path };
        }
      }
    }
    return undefined;
  }

  /** Straight at where the target last was and out the other side, or just to it if there's no way past. */
  private throughSmoke(
    self: VehicleView,
    world: SimQueries,
  ): { readonly point: Vec2; readonly path: readonly Vec2[] } | undefined {
    const { lastSeen } = this.smoke;
    if (lastSeen === undefined) {
      return undefined;
    }
    const here = self.transform.position;
    const onward = Vec2.fromHeading(lastSeen.sub(here).heading()).scale(this.def.rush.beyond);
    const past = lastSeen.add(onward);
    this.rush ??= world.navGrid?.isOpenAt(past) === true ? past : lastSeen;
    const path = world.findPath(here, this.rush, self.id);
    return path === undefined || path.length === 0 ? undefined : { point: this.rush, path };
  }

  private setPoint(
    self: VehicleView,
    next: { readonly point: Vec2; readonly path: readonly Vec2[] },
  ): void {
    this.spot = next.point;
    this.follower.setPath(next.path, self.transform.position, true);
  }

  private pointRound(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    direction: 1 | -1,
  ): { readonly point: Vec2; readonly path: readonly Vec2[] } | undefined {
    const { radii, strides, maxDetour } = this.def.circle;
    const here = self.transform.position;
    const center = target.transform.position;
    const bearing = here.sub(center).heading();
    for (const stride of strides) {
      for (const radius of radii) {
        const point = center.add(Vec2.fromHeading(bearing + direction * stride).scale(radius));
        if (world.navGrid?.isOpenAt(point) !== true) {
          continue;
        }
        const path = world.findPath(here, point, self.id);
        if (path === undefined || path.length === 0) {
          continue;
        }
        if (pathLength(here, path) <= maxDetour * here.distanceTo(point)) {
          return { point, path };
        }
      }
    }
    return undefined;
  }

  private way(self: VehicleView): 1 | -1 {
    this.direction ??= self.id % 2 === 0 ? 1 : -1;
    return this.direction;
  }

  private turnBack(self: VehicleView): void {
    this.direction = this.way(self) === 1 ? -1 : 1;
  }

  /** Gun on the target whenever it is in sight and range; empty otherwise, so the gun points ahead. */
  private shoot(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
  ): Partial<VehicleCommand> {
    const { gun } = this.def;
    const pivot = self.turretPivot();
    const inRange = pivot.distanceTo(target.transform.position) <= gun.range;
    if (inRange && this.smoke.blind) {
      return this.shootBlind(self, world, tick);
    }
    if (!inRange || !canSee(world, self, target)) {
      this.holding = false;
      this.allyInLine = false;
      return {};
    }
    const aimPoint = leadPoint(self, target, gun.aimLead);
    const error = Math.abs(angleDelta(self.turret.heading, aimPoint.sub(pivot).heading()));
    const onTarget = error <= gun.tolerance * (this.holding ? gun.holdSlack : 1);
    this.allyInLine = onTarget && allyInLineOfFire(world, self, target, gun.allyCheckRadius);
    this.holding = onTarget && !this.allyInLine;
    return { aimPoint, firePrimary: this.holding };
  }

  private shootBlind(self: VehicleView, world: SimQueries, tick: number): Partial<VehicleCommand> {
    const { gun, rush } = this.def;
    const aimPoint = this.smoke.aimPoint(self, rush.scatter, tick);
    if (aimPoint === undefined) {
      return {};
    }
    const heading = aimPoint.sub(self.turretPivot()).heading();
    const error = Math.abs(angleDelta(self.turret.heading, heading));
    const onTarget = error <= gun.tolerance * (this.holding ? gun.holdSlack : 1);
    this.allyInLine = onTarget && allyBefore(world, self, aimPoint, gun.allyCheckRadius);
    this.holding = onTarget && !this.allyInLine;
    return { aimPoint, firePrimary: this.holding };
  }
}

function ringOffsets(step: number): readonly number[] {
  const offsets = [0];
  for (let angle = step; angle < Math.PI - 1e-9; angle += step) {
    offsets.push(angle, -angle);
  }
  offsets.push(Math.PI);
  return offsets;
}

function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let length = 0;
  let last = from;
  for (const point of path) {
    length += last.distanceTo(point);
    last = point;
  }
  return length;
}
