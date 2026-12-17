import type { EntityId } from '../core/Entity';
import type { SimQueries } from '../core/SimQueries';
import { secondsToTicks, TICK_SECONDS } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { chooseFiringSpot } from './FiringSpots';
import type { SquadAiDef } from './SquadAiDef';

/** With nowhere to go yet, or none that sees the target, it looks again this often (s). */
const RETRY_TIME = 0.5;

interface Member {
  /** Where he is, or is heading. */
  spot: Vec2 | undefined;
  /** In place with the target in view: he covers the others while they move. */
  covering: boolean;
}

/**
 * What the soldiers of one squad share (infantry plan): roughly where to fight,
 * which spots are taken, and who is covering whom. Everything else each
 * soldier decides for himself. Their controllers hold it between them; it is
 * changed only while they decide, in world order, so runs replay identically.
 */
export class Squad {
  private readonly members = new Map<EntityId, Member>();
  private place: Vec2 | undefined;
  private lastTick = -1;
  private chosenAt = 0;
  private retryAt = 0;
  private ticksLost = 0;

  constructor(readonly def: SquadAiDef) {}

  /** The middle of the ground it fights from; each soldier stays within `def.leash` of it. */
  get anchor(): Vec2 | undefined {
    return this.place;
  }

  others(id: EntityId): EntityId[] {
    return [...this.members.keys()].filter((other) => other !== id);
  }

  /** Spots the others hold or are heading for. */
  spotsBut(id: EntityId): Vec2[] {
    return [...this.members].flatMap(([other, { spot }]) =>
      other === id || spot === undefined ? [] : [spot],
    );
  }

  report(id: EntityId, spot: Vec2 | undefined, covering: boolean): void {
    this.members.set(id, { spot, covering });
  }

  /**
   * Covering fire: at most half the squad (rounded up) is on the move or
   * behind cover at once, so someone always keeps shooting. With nobody in a
   * position to shoot there is nothing to wait for.
   */
  mayLeave(id: EntityId): boolean {
    const others = [...this.members].filter(([other]) => other !== id).map(([, member]) => member);
    const covering = others.filter((member) => member.covering).length;
    const away = others.length - covering;
    return covering === 0 || away < Math.ceil(this.members.size / 2);
  }

  /** Once a tick, by whichever soldier decides first: forget the fallen, move on when it is time. */
  update(world: SimQueries, self: VehicleView, target: VehicleView, tick: number): void {
    if (tick === this.lastTick) {
      return;
    }
    this.lastTick = tick;
    for (const id of [...this.members.keys()]) {
      if (world.vehicle(id) === undefined) {
        this.members.delete(id);
      }
    }
    this.ticksLost = this.stillGood(world, self, target) ? 0 : this.ticksLost + 1;
    const lost = this.ticksLost * TICK_SECONDS >= this.def.lostTime;
    const due = tick - this.chosenAt >= secondsToTicks(this.def.holdTime);
    if ((this.place === undefined || lost || due) && tick >= this.retryAt) {
      this.choosePlace(world, self, target, tick);
    }
  }

  private stillGood(world: SimQueries, self: VehicleView, target: VehicleView): boolean {
    const at = target.transform.position;
    const reach = Math.max(...this.def.spots.rings) + this.def.leash;
    return (
      this.place !== undefined &&
      this.place.distanceTo(at) <= reach &&
      // Smoke is each soldier's own business; only walls send the squad elsewhere.
      world.lineOfSight(this.place, at, { viewer: self.id, target: target.id, throughSmoke: true })
    );
  }

  private choosePlace(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
  ): void {
    this.retryAt = tick + secondsToTicks(RETRY_TIME);
    const others = world
      .vehicles()
      .filter(({ id, faction }) => faction === self.faction && !this.members.has(id))
      .filter(({ id }) => id !== self.id)
      .map(({ transform }) => transform.position);
    const place = chooseFiringSpot(world, self, target, this.def.spots, {
      repositioning: this.place !== undefined,
      apartFrom: others,
    });
    if (place !== undefined) {
      this.chosenAt = tick;
      this.ticksLost = 0;
      this.place = place;
    }
  }
}
