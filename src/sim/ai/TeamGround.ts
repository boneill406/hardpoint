import type { SimQueries } from '../core/SimQueries';
import { secondsToTicks } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { chooseContactGround } from './contactGround';
import { chooseCornerGround } from './cornerGround';
import { chooseFiringSpot } from './FiringSpots';
import type { SquadAiDef } from './SquadAiDef';

/** With nowhere to go yet, or none that sees the target, it looks again this often (s). */
const RETRY_TIME = 0.5;

/** What a team needs to know of the rest when it picks new ground. */
export interface GroundSearch {
  /** The other team's ground: come at the target from another side. */
  readonly otherTeam: Vec2 | undefined;
  readonly apartFrom: readonly Vec2[];
  /** The other team is shooting, so this one may cross open ground. */
  readonly covered: boolean;
}

/** The ground one team of a squad fights from, and when it is time for another. */
export class TeamGround {
  private spot: Vec2 | undefined;
  /** How far (u) the team has pressed in so far. */
  private pressed = 0;
  private chosenAt = 0;
  private retryAt = 0;
  private lostSince: number | undefined;

  constructor(readonly def: SquadAiDef) {}

  get place(): Vec2 | undefined {
    return this.spot;
  }

  /** `contact`: in contact (P2a), the middle of the team, near which it fights now. */
  update(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
    rest: () => GroundSearch,
    contact?: Vec2,
  ): void {
    this.lostSince = this.stillGood(world, self, target) ? undefined : (this.lostSince ?? tick);
    const lost =
      this.lostSince !== undefined && tick - this.lostSince >= secondsToTicks(this.def.lostTime);
    const due = tick - this.chosenAt >= secondsToTicks(this.def.holdTime);
    const astray = this.farFrom(contact);
    if ((this.spot !== undefined && !lost && !due && !astray) || tick < this.retryAt) {
      return;
    }
    // Only a try that finds nothing waits to try again: one that does leaves good ground.
    this.retryAt = tick + secondsToTicks(RETRY_TIME);
    const search = rest();
    // Lost ground, or ground the fight has left behind, needs nobody's leave.
    const urgent = lost || astray;
    if (!urgent && !search.covered) {
      return;
    }
    const pressing = this.spot !== undefined && !urgent;
    const step = pressing ? (this.def.press?.step ?? 0) : 0;
    const pressed = this.pressed + step;
    const place =
      contact !== undefined && this.def.contact !== undefined
        ? this.pressIn(world, self, target, contact, step, search.apartFrom)
        : this.choose(world, self, target, this.closerBy(pressed), search);
    if (place !== undefined) {
      this.take(place, tick);
      this.pressed = pressed;
    }
  }

  /** In contact, the team's ground is more than a leash further off than it would choose now: past you, or behind it. */
  private farFrom(middle: Vec2 | undefined): boolean {
    const { contact, leash } = this.def;
    if (middle === undefined || contact === undefined || this.spot === undefined) {
      return false;
    }
    return this.spot.distanceTo(middle) > contact.reach + leash;
  }

  /**
   * Contact has begun (P2a): the team keeps its ground if that is near where
   * it is now and still sees the target; otherwise it picks near ground at
   * once, with nobody's leave. `middle`: the middle of the team.
   */
  meetContact(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
    middle: Vec2,
    apartFrom: readonly Vec2[],
  ): void {
    const { contact } = this.def;
    if (contact === undefined) {
      return;
    }
    const near = this.spot !== undefined && this.spot.distanceTo(middle) <= contact.reach;
    if (near && this.stillGood(world, self, target)) {
      return;
    }
    const place = chooseContactGround(world, self, target, this.def, middle, 0, apartFrom);
    if (place !== undefined) {
      this.take(place, tick);
    }
  }

  /** In contact: near ground, `step` u nearer than the team is, no nearer than `press.closest`. */
  private pressIn(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    middle: Vec2,
    step: number,
    apartFrom: readonly Vec2[],
  ): Vec2 | undefined {
    const closest = this.def.press?.closest ?? 0;
    const room = Math.max(0, middle.distanceTo(target.transform.position) - closest);
    const closer = Math.min(step, room);
    return chooseContactGround(world, self, target, this.def, middle, closer, apartFrom);
  }

  /** Ground with corners if it wants them, or any that sees the target. */
  private choose(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    spots: SquadAiDef['spots'],
    { otherTeam, apartFrom }: GroundSearch,
  ): Vec2 | undefined {
    const search = { repositioning: this.spot !== undefined, apartFrom, pinnedFrom: otherTeam };
    const { corners } = this.def;
    return (
      (corners &&
        chooseCornerGround(world, self, target, corners, { ...this.def, spots }, search)) ??
      chooseFiringSpot(world, self, target, spots, search)
    );
  }

  private take(place: Vec2, tick: number): void {
    this.spot = place;
    this.chosenAt = tick;
    this.lostSince = undefined;
    this.retryAt = tick;
  }

  /** The team's distances to the target, shifted in. */
  private closerBy(pressed: number): SquadAiDef['spots'] {
    const { spots, press } = this.def;
    const nearest = Math.min(...spots.rings);
    const shift = press === undefined ? 0 : Math.min(pressed, Math.max(0, nearest - press.closest));
    return { ...spots, rings: spots.rings.map((ring) => ring - shift) };
  }

  private stillGood(world: SimQueries, self: VehicleView, target: VehicleView): boolean {
    const at = target.transform.position;
    const reach = Math.max(...this.def.spots.rings) + this.def.leash;
    return (
      this.spot !== undefined &&
      this.spot.distanceTo(at) <= reach &&
      // Smoke is each soldier's own business; only walls send the team elsewhere.
      world.lineOfSight(this.spot, at, { viewer: self.id, target: target.id, throughSmoke: true })
    );
  }
}
