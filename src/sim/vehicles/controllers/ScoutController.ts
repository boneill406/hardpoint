import { allyInLineOfFire, canSee, leadPoint, nearestHostile, onlyClear } from '../../ai/gunnery';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import type { ScoutAiDef } from '../../ai/ScoutAiDef';
import { angleDelta } from '../../core/angles';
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
 * Drives the scout (M7-2b3): the opposite of `AiController`, which parks to
 * shoot. It never stops: it picks a point part of the way round its target,
 * drives there, and picks the next, its gun on the target all the while. When
 * cover makes the way round too long, it turns back and circles the other way.
 *
 * Deterministic: decisions depend only on the tick, the world and its own state.
 */
export class ScoutController implements EnemyController {
  private readonly follower: PathFollower;
  private spot: Vec2 | undefined;
  /** Which way round: 1 = clockwise from above. Set from its id, so a pair splits up. */
  private direction: 1 | -1 | undefined;
  private holding = false;
  private allyInLine = false;
  private idle = false;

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

  decide({ tick, vehicle, world }: ControllerContext): VehicleCommand {
    const target = nearestHostile(world, vehicle);
    this.idle = target === undefined;
    if (target === undefined) {
      return IDLE_COMMAND;
    }
    return { ...this.circle(vehicle, target, world, tick), ...this.shoot(vehicle, target, world) };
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
      this.pickPoint(self, target, world);
      step = this.follow(self, world);
    }
    const { position, heading } = self.transform;
    const aimPoint = position.add(Vec2.fromHeading(heading).scale(STOW_DISTANCE));
    return { ...IDLE_COMMAND, throttle: step.throttle, turn: step.turn, aimPoint };
  }

  private follow(self: VehicleView, world: SimQueries): FollowStep {
    return this.follower.update(self.transform, () => onlyClear(world, self, 1));
  }

  /** The next point round the target: this way if the road allows, else the other way. */
  private pickPoint(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const onward = this.pointRound(self, target, world, this.way(self));
    if (onward !== undefined) {
      this.setPoint(self, onward);
      return;
    }
    this.turnBack(self);
    const back = this.pointRound(self, target, world, this.way(self));
    // Nowhere round it either way: just close in, and look again next time.
    const position = target.transform.position;
    const path = world.findPath(self.transform.position, position, self.id) ?? [];
    this.setPoint(self, back ?? { point: position, path });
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
  ): Partial<VehicleCommand> {
    const { gun } = this.def;
    const pivot = self.turretPivot();
    const inRange = pivot.distanceTo(target.transform.position) <= gun.range;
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
