import type { SentryAiDef } from '../../ai/SentryAiDef';
import { angleDelta } from '../../core/angles';
import { secondsToTicks } from '../../core/time';
import type { EntityId } from '../../core/Entity';
import type { SimQueries } from '../../core/SimQueries';
import { Vec2 } from '../../core/Vec2';
import { IDLE_COMMAND, type VehicleCommand } from '../VehicleCommand';
import type { VehicleView } from '../VehicleView';
import type { Controller, ControllerContext } from './Controller';

/**
 * Runs a deployed sentry (walker spike): it never drives; it turns its turret
 * toward the nearest enemy it can see in range and fires once the gun is on
 * it, unless an ally (its owner, say) is in the line of fire. For its first
 * `setupSeconds` it does nothing: it is unfolding. No telegraph:
 * the windup is an enemy rule (GDD §5), and the sentry's gun has none.
 *
 * Only returns a `VehicleCommand`, like every controller, so the sentry aims
 * and fires under the same rules as a tank. Deterministic: it reads only the
 * world.
 */
export class SentryController implements Controller {
  /** Ticks it takes to unfold before it aims or fires. */
  readonly setupTicks: number;
  private ticksDone = 0;

  constructor(
    /** The vehicle that deployed it (one sentry each: placing a new one shuts the old down). */
    readonly owner: EntityId,
    private readonly def: SentryAiDef,
  ) {
    this.setupTicks = secondsToTicks(def.setupSeconds);
  }

  /** Ticks of setup done (0 … `setupTicks`), so the view can unfold in step with it. */
  get setupDone(): number {
    return Math.min(this.ticksDone, this.setupTicks);
  }

  decide({ vehicle, world }: ControllerContext): VehicleCommand {
    if (this.ticksDone < this.setupTicks) {
      this.ticksDone++;
      return IDLE_COMMAND; // still unfolding: turret still, gun silent
    }
    const target = this.visibleTarget(vehicle, world);
    if (target === undefined) {
      return IDLE_COMMAND; // holds its turret where it last pointed
    }
    const pivot = vehicle.turretPivot();
    const aimPoint = target.transform.position;
    const aimError = angleDelta(vehicle.turret.heading, aimPoint.sub(pivot).heading());
    const onTarget = Math.abs(aimError) <= this.def.turretTolerance;
    const fire = onTarget && !this.allyInLine(vehicle, target, world);
    return { ...IDLE_COMMAND, aimPoint, firePrimary: fire };
  }

  /** The closest living enemy within range that it has line of sight to (smoke hides them too). */
  private visibleTarget(self: VehicleView, world: SimQueries): VehicleView | undefined {
    const pivot = self.turretPivot();
    let best: VehicleView | undefined;
    let bestDistance = this.def.range;
    for (const vehicle of world.vehicles()) {
      if (vehicle.faction === self.faction || vehicle.health.depleted) {
        continue;
      }
      const distance = vehicle.transform.position.distanceTo(pivot);
      if (distance > bestDistance) {
        continue;
      }
      const sight = { viewer: self.id, target: vehicle.id };
      if (world.lineOfSight(pivot, vehicle.transform.position, sight)) {
        best = vehicle;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** True if the first vehicle a shot along the turret would hit before the target is on our side. */
  private allyInLine(self: VehicleView, target: VehicleView, world: SimQueries): boolean {
    const pivot = self.turretPivot();
    const reach = pivot.distanceTo(target.transform.position);
    const end = pivot.add(Vec2.fromHeading(self.turret.heading).scale(reach));
    const hit = world.firstVehicleHit(pivot, end, this.def.allyCheckRadius, self.id);
    return hit !== undefined && hit.id !== target.id && hit.faction === self.faction;
  }
}
