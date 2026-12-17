import { chooseFiringSpot } from '../../ai/FiringSpots';
import { allyInLineOfFire, canSee, leadPoint, nearestHostile } from '../../ai/gunnery';
import type { InfantryAiDef } from '../../ai/InfantryAiDef';
import { PathFollower, type FollowStep } from '../../ai/PathFollower';
import { SmokeWatch } from '../../ai/SmokeWatch';
import { angleDelta } from '../../core/angles';
import type { SimQueries } from '../../core/SimQueries';
import { TICK_SECONDS } from '../../core/time';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { AiDebug, AiState, EnemyController } from './AiDebug';
import type { ControllerContext } from './Controller';

/** On the move the squad faces this far ahead along its way (u). */
const LOOK_DISTANCE = 10;

/**
 * Leads a squad on foot (infantry plan): walk to a spot that sees the target,
 * by cover if there is any; stand there and shoot for a while; move on. It
 * only shoots standing still, which is the player's chance to close in. While
 * smoke hides the target it stays put and holds fire.
 *
 * Deterministic: decisions depend only on the tick, the world and its own state.
 */
export class InfantryController implements EnemyController {
  private readonly follower: PathFollower;
  private readonly smoke = new SmokeWatch();
  private mode: AiState = 'idle';
  private spot: Vec2 | undefined;
  /** Just started moving: pick a spot now rather than at the next planning tick. */
  private needsSpot = true;
  private standingTicks = 0;
  private ticksWithoutSight = 0;
  private holding = false;
  private allyInLine = false;

  constructor(private readonly def: InfantryAiDef) {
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
      this.spot = undefined;
      return IDLE_COMMAND;
    }
    const seen = canSee(world, vehicle, target);
    this.smoke.update(world, vehicle, target, seen);
    if (vehicle.pinned || this.smoke.blind) {
      return this.stayDown(vehicle.pinned ? 'pinned' : 'blind');
    }
    if (this.mode === 'engage') {
      return this.engage(vehicle, target, world, seen);
    }
    this.mode = 'advance';
    return this.advance(vehicle, target, world, tick, seen);
  }

  /** Time spent lying low isn't time stuck, and afterward it picks a fresh spot. */
  private stayDown(mode: 'pinned' | 'blind'): VehicleCommand {
    this.mode = mode;
    this.spot = undefined;
    this.holding = false;
    this.allyInLine = false;
    this.needsSpot = true;
    this.follower.stop();
    return IDLE_COMMAND;
  }

  private advance(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    tick: number,
    seen: boolean,
  ): VehicleCommand {
    const every = Math.round(this.def.replanInterval / TICK_SECONDS);
    // Staggered by id, like the tanks' planning (M4 plan D3).
    const due = (tick + self.id * 7) % every === 0;
    if (due || this.needsSpot) {
      this.needsSpot = false;
      this.plan(self, target, world);
    }
    const step = this.follower.update(self.transform);
    if (step.status === 'replan') {
      this.plan(self, target, world);
    } else if (step.status === 'gave-up') {
      this.spot = undefined;
    }
    const there = step.status === 'arrived' || step.status === 'idle';
    if (there && this.spot !== undefined && seen && this.inRange(self, target)) {
      this.mode = 'engage';
      this.standingTicks = 0;
      this.ticksWithoutSight = 0;
      this.follower.stop();
    } else if (there) {
      this.spot = undefined;
    }
    return walk(self, step);
  }

  /** Keeps walking to its spot while that still sees the target; otherwise picks another. */
  private plan(self: VehicleView, target: VehicleView, world: SimQueries): void {
    const sight = { viewer: self.id, target: target.id };
    const keep =
      this.spot !== undefined &&
      this.spot.distanceTo(target.transform.position) <= this.def.maxRange &&
      world.lineOfSight(this.spot, target.transform.position, sight);
    const spot =
      keep && this.spot !== undefined
        ? this.spot
        : (chooseFiringSpot(world, self, target, this.def.spots, { repositioning: true }) ??
          target.transform.position);
    this.spot = spot;
    const from = self.transform.position;
    const path = world.findPath(from, spot, self.id);
    this.follower.setPath(path ?? [], from, keep);
  }

  private engage(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    seen: boolean,
  ): VehicleCommand {
    this.standingTicks++;
    this.ticksWithoutSight = seen ? 0 : this.ticksWithoutSight + 1;
    const stoodLongEnough = this.standingTicks * TICK_SECONDS >= this.def.standTime;
    const lostSight = this.ticksWithoutSight * TICK_SECONDS >= this.def.lostSightTime;
    if (stoodLongEnough || lostSight || !this.inRange(self, target)) {
      this.mode = 'advance';
      this.spot = undefined;
      this.holding = false;
      this.allyInLine = false;
      this.needsSpot = true;
      this.follower.setPath([], self.transform.position, false);
      return IDLE_COMMAND;
    }
    const { gun } = this.def;
    const aimPoint = leadPoint(self, target, gun.aimLead);
    const off = angleDelta(self.turret.heading, aimPoint.sub(self.turretPivot()).heading());
    const tolerance = gun.tolerance * (this.holding ? gun.holdSlack : 1);
    const onTarget = seen && Math.abs(off) <= tolerance;
    this.allyInLine = onTarget && allyInLineOfFire(world, self, target, gun.allyCheckRadius);
    this.holding = onTarget && !this.allyInLine;
    return { ...IDLE_COMMAND, aimPoint, firePrimary: this.holding };
  }

  private inRange(self: VehicleView, target: VehicleView): boolean {
    const distance = self.transform.position.distanceTo(target.transform.position);
    return distance <= this.def.maxRange;
  }
}

/** A path step as walking: straight at the next point, or back and to one side when stuck. */
function walk(self: VehicleView, step: FollowStep): VehicleCommand {
  const { position, heading } = self.transform;
  let move = Vec2.ZERO;
  if (step.status === 'driving' && step.toward !== undefined) {
    move = step.toward.sub(position).normalize();
  } else if (step.status === 'unsticking') {
    move = Vec2.fromHeading(heading + Math.PI - (step.turn * Math.PI) / 4);
  }
  if (move.length() === 0) {
    return IDLE_COMMAND;
  }
  return { ...IDLE_COMMAND, move, aimPoint: position.add(move.scale(LOOK_DISTANCE)) };
}
