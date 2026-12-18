import type { SimQueries } from '../core/SimQueries';
import { TICK_SECONDS } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { VehicleView } from '../vehicles/VehicleView';
import type { GrenadeAiDef } from './InfantryAiDef';
import type { Squad } from './Squad';

/** Reload at or above this counts as loaded (`utilityReload` is 0 … 1). */
const LOADED = 0.999;

/**
 * When a soldier with grenades throws one, and where (P3, the sergeant): at a
 * target that has sat still in his sight, or at where the squad last saw one
 * that has gone behind cover, if the throw would get there. Never with a
 * friend where it would land. He watches the target every tick, seen or not.
 */
export class Grenadier {
  /** Where the target has stayed since `since` (tick). */
  private anchor: Vec2 | undefined;
  private since = 0;

  constructor(private readonly def: GrenadeAiDef) {}

  watch(target: VehicleView, tick: number): void {
    const here = target.transform.position;
    if (this.anchor === undefined || here.distanceTo(this.anchor) > this.def.parked.within) {
      this.anchor = here;
      this.since = tick;
    }
  }

  /** The target has stayed put long enough to be worth a grenade. */
  parked(tick: number): boolean {
    return (tick - this.since) * TICK_SECONDS >= this.def.parked.seconds;
  }

  /** Where to throw now, if anywhere. */
  choose(
    self: VehicleView,
    target: VehicleView,
    world: SimQueries,
    squad: Squad,
    seen: boolean,
    tick: number,
  ): Vec2 | undefined {
    const arc = thrownArc(self.def);
    if (arc === undefined || self.utilityReload < LOADED) {
      return undefined;
    }
    const point = seen ? this.parkedAt(target, tick) : this.hiddenAt(squad, tick);
    if (point === undefined) {
      return undefined;
    }
    const range = self.transform.position.distanceTo(point);
    if (range < arc.minRange || range > arc.maxRange) {
      return undefined;
    }
    const landing = world.lobLanding(self.id, 'utility', point);
    if (landing === undefined || landing.distanceTo(point) > this.def.landsWithin) {
      return undefined;
    }
    return friendNear(world, self, landing, this.def.friendRoom) ? undefined : point;
  }

  private parkedAt(target: VehicleView, tick: number): Vec2 | undefined {
    return this.parked(tick) ? target.transform.position : undefined;
  }

  /** Out of sight: where the squad last saw it, if that was recent. */
  private hiddenAt(squad: Squad, tick: number): Vec2 | undefined {
    const sighting = squad.lastSighting;
    if (sighting === undefined) {
      return undefined;
    }
    const age = (tick - sighting.tick) * TICK_SECONDS;
    return age <= this.def.sightedWithin ? sighting.at : undefined;
  }
}

/** The arc of what `def` throws with its utility trigger, if it is lobbed. */
function thrownArc(def: VehicleDef): { minRange: number; maxRange: number } | undefined {
  const hardpoint = def.hardpoints.find((candidate) => candidate.trigger === 'utility');
  const weapon = hardpoint === undefined ? undefined : def.loadout[hardpoint.id];
  return weapon?.projectile.arc;
}

/** Anyone of his side (but him) within `room` u of `point`. */
function friendNear(world: SimQueries, self: VehicleView, point: Vec2, room: number): boolean {
  return world
    .vehicles()
    .some(
      (vehicle) =>
        vehicle.id !== self.id &&
        vehicle.faction === self.faction &&
        vehicle.transform.position.distanceTo(point) <= room,
    );
}
