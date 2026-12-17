import type { SimQueries } from '../core/SimQueries';
import { secondsToTicks } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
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

  update(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
    rest: () => GroundSearch,
  ): void {
    this.lostSince = this.stillGood(world, self, target) ? undefined : (this.lostSince ?? tick);
    const lost =
      this.lostSince !== undefined && tick - this.lostSince >= secondsToTicks(this.def.lostTime);
    const due = tick - this.chosenAt >= secondsToTicks(this.def.holdTime);
    if ((this.spot !== undefined && !lost && !due) || tick < this.retryAt) {
      return;
    }
    this.retryAt = tick + secondsToTicks(RETRY_TIME);
    const { otherTeam, apartFrom, covered } = rest();
    if (!lost && !covered) {
      return;
    }
    const search = {
      repositioning: this.spot !== undefined,
      apartFrom,
      pinnedFrom: otherTeam,
    };
    const pressed =
      this.pressed + (this.spot !== undefined && !lost ? (this.def.press?.step ?? 0) : 0);
    const spots = this.closerBy(pressed);
    const { corners } = this.def;
    const place =
      (corners &&
        chooseCornerGround(world, self, target, corners, { ...this.def, spots }, search)) ??
      chooseFiringSpot(world, self, target, spots, search);
    if (place !== undefined) {
      this.spot = place;
      this.pressed = pressed;
      this.chosenAt = tick;
      this.lostSince = undefined;
    }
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
