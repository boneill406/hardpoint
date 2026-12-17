import type { SimQueries } from '../core/SimQueries';
import { TICK_SECONDS } from '../core/time';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/** Smoke must hide the target this long (s) before it counts, so a wisp at the edge of sight changes nothing. */
const HIDDEN_FOR = 0.3;

/**
 * What a crew knows of a target that smoke, and only smoke, hides (P69): where
 * it last was, as far as they can tell. Asked every tick, seen or not.
 *
 * Being hit gives the shooter's place away: the crew notices its own health
 * drop and takes it that the shot came from where the target is now.
 */
export class SmokeWatch {
  private hiddenTicks = 0;
  private sinceHit = Number.POSITIVE_INFINITY;
  /** Undefined until the first look, so a fresh tank doesn't think it was just hit. */
  private health: number | undefined;
  private last: Vec2 | undefined;
  /** Something solid has hidden the target since `last`: no longer worth going by once it's back in the open. */
  private stale = false;
  /** Where it was looking from when smoke hid the target. */
  private from: Vec2 | undefined;

  update(world: SimQueries, self: VehicleView, target: VehicleView, seen: boolean): void {
    const at = target.transform.position;
    const hit = this.health !== undefined && self.health.current < this.health;
    this.health = self.health.current;
    this.sinceHit = hit ? 0 : this.sinceHit + TICK_SECONDS;
    const from = self.turretPivot();
    if (seen || !solidlyClear(world, self, from, target)) {
      this.hiddenTicks = 0;
      this.stale = !seen;
      this.last = seen ? at : this.last;
      return;
    }
    this.hiddenTicks++;
    this.from = from;
    if (hit || this.stale || this.last === undefined) {
      this.last = at;
      this.stale = false;
    }
  }

  /** The target is behind or inside smoke, and would be in plain sight without it. */
  get blind(): boolean {
    return this.hiddenTicks * TICK_SECONDS >= HIDDEN_FOR;
  }

  /**
   * Is the smoke it was blinded by still in the way, seen from where it stood?
   * For one that has since gone behind cover, where a wall hides the target too.
   */
  stillThere(world: SimQueries, self: VehicleView, target: VehicleView): boolean {
    if (this.from === undefined) {
      return false;
    }
    const sight = { viewer: self.id, target: target.id };
    const clear = world.lineOfSight(this.from, target.transform.position, sight);
    return !clear && solidlyClear(world, self, this.from, target);
  }

  /** Where to look and shoot: undefined until it has something to go on. */
  get lastSeen(): Vec2 | undefined {
    return this.last;
  }

  hitWithin(seconds: number): boolean {
    return this.sinceHit <= seconds;
  }

  /** It came upon the target after all (a scout brushing past): now it knows where it is. */
  foundAt(position: Vec2): void {
    this.last = position;
  }

  /** Where to aim: the place it was last known, wandering up to `scatter` u either side, slowly enough for a heavy to keep its gun on it. */
  aimPoint(self: VehicleView, scatter: number, tick: number): Vec2 | undefined {
    if (this.last === undefined) {
      return undefined;
    }
    const across = Vec2.fromHeading(this.last.sub(self.turretPivot()).heading() + Math.PI / 2);
    return this.last.add(across.scale(Math.sin(tick * 0.05 + self.id * 1.7) * scatter));
  }
}

/** Nothing solid between `from` and the target: smoke may be. */
function solidlyClear(
  world: SimQueries,
  self: VehicleView,
  from: Vec2,
  target: VehicleView,
): boolean {
  const sight = { viewer: self.id, target: target.id, throughSmoke: true };
  return world.lineOfSight(from, target.transform.position, sight);
}

/** Would a shot along the turret, as far as `point`, hit one of its own side first? */
export function allyBefore(
  world: SimQueries,
  self: VehicleView,
  point: Vec2,
  radius: number,
): boolean {
  const pivot = self.turretPivot();
  const end = pivot.add(Vec2.fromHeading(self.turret.heading).scale(pivot.distanceTo(point)));
  const hit = world.firstVehicleHit(pivot, end, radius, self.id);
  return hit !== undefined && hit.faction === self.faction;
}
