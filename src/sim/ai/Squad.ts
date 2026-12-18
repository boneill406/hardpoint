import type { EntityId } from '../core/Entity';
import type { SimQueries } from '../core/SimQueries';
import { secondsToTicks } from '../core/time';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { SquadAiDef } from './SquadAiDef';
import { TeamGround, type GroundSearch } from './TeamGround';

/** A squad fights as two teams: the base holds you with fire while the other goes round. */
export type Team = 'base' | 'flank';

interface Member {
  readonly team: Team;
  /** Where he is, or is heading. */
  spot: Vec2 | undefined;
  /** In place with the target in view: he covers the others while they move. */
  covering: boolean;
  /** On his way somewhere: while he is, the other team holds its places (P2c). */
  moving: boolean;
}

/** Where one of them last saw the target, and when (tick). */
export interface Sighting {
  readonly at: Vec2;
  readonly tick: number;
}

/** A team waiting to move this recently (ticks) goes before the one that moved last (P2c). */
const WAITING_TICKS = 1;

/**
 * What the soldiers of one squad share (infantry plan): each team's ground,
 * which spots are taken, and who is covering whom. Everything else each
 * soldier decides for himself. The base team opens fire first; then the other
 * moves to ground well round from it, and after that they take turns, one
 * moving only while the other holds and shoots (`mayMove`, P2c). Once any of them is in contact with
 * you, all of them are, and each team fights from where it is (P2a). Their
 * controllers hold it between them; it is changed only while they decide, in
 * world order, so runs replay identically.
 */
export class Squad {
  private readonly members = new Map<EntityId, Member>();
  private readonly grounds: Readonly<Record<Team, TeamGround>>;
  private readonly lastTick: Record<Team, number> = { base: -1, flank: -1 };
  /** In contact before this tick. */
  private contactUntil = Number.NEGATIVE_INFINITY;
  /** Bounding (P2c): which team last set off, and when each last wanted to. */
  private lastMoved: Team | undefined;
  private readonly wanted: Record<Team, number> = {
    base: Number.NEGATIVE_INFINITY,
    flank: Number.NEGATIVE_INFINITY,
  };
  private sighting: Sighting | undefined;

  constructor(base: SquadAiDef, flank: SquadAiDef = base) {
    this.grounds = { base: new TeamGround(base), flank: new TeamGround(flank) };
  }

  defOf(team: Team): SquadAiDef {
    return this.grounds[team].def;
  }

  /** The middle of the ground a team fights from; each soldier stays within `leash` of it. */
  anchorOf(team: Team): Vec2 | undefined {
    return this.grounds[team].place ?? this.grounds[other(team)].place;
  }

  others(id: EntityId): EntityId[] {
    return [...this.members.keys()].filter((member) => member !== id);
  }

  /** Spots the others hold or are heading for. */
  spotsBut(id: EntityId): Vec2[] {
    return [...this.members].flatMap(([member, { spot }]) =>
      member === id || spot === undefined ? [] : [spot],
    );
  }

  report(
    id: EntityId,
    team: Team,
    spot: Vec2 | undefined,
    covering: boolean,
    moving: boolean,
  ): void {
    this.members.set(id, { team, spot, covering, moving });
  }

  /**
   * Bounding (P2c): may he set off from where he is? Only while the other team
   * holds its places with someone shooting, or has nobody left; and if both
   * teams want to go, the one that went last waits. A yes is his team's turn,
   * so ask only when about to move.
   */
  mayMove(id: EntityId, tick: number): boolean {
    const team = this.members.get(id)?.team;
    if (team === undefined) {
      return true;
    }
    const theirs = [...this.members.values()].filter((member) => member.team !== team);
    if (theirs.length === 0) {
      return true;
    }
    this.wanted[team] = tick;
    const holding = !theirs.some((member) => member.moving);
    const shooting = theirs.some((member) => member.covering);
    const theirTurn = this.lastMoved === team && tick - this.wanted[other(team)] <= WAITING_TICKS;
    if (!holding || !shooting || theirTurn) {
      return false;
    }
    this.lastMoved = team;
    return true;
  }

  /**
   * Covering fire: he may hide or move only while somebody else is shooting,
   * unless nobody else is left.
   */
  mayLeave(id: EntityId): boolean {
    const others = [...this.members].filter(([member]) => member !== id);
    return others.length === 0 || others.some(([, member]) => member.covering);
  }

  /** Whether any of them has been hit, put under your gun or seen you in range, and you haven't been out of all their sight for long since (P2a). */
  inContact(tick: number): boolean {
    return tick < this.contactUntil;
  }

  /**
   * What one soldier makes of you this tick: `alarmed` (hit, under your gun,
   * or seeing you in his range) brings the squad into contact; `seeing` you
   * at all keeps it there. As contact begins, each team settles its ground.
   */
  /** Where any of them last saw the target: the sergeant throws there once it hides (P3). */
  get lastSighting(): Sighting | undefined {
    return this.sighting;
  }

  sense(
    world: SimQueries,
    self: VehicleView,
    target: VehicleView,
    tick: number,
    alarmed: boolean,
    seeing: boolean,
  ): void {
    if (seeing) {
      this.sighting = { at: target.transform.position, tick };
    }
    const forget = this.forget();
    const inContact = this.inContact(tick);
    if (forget === undefined || !(alarmed || (seeing && inContact))) {
      return;
    }
    this.contactUntil = Math.max(this.contactUntil, tick + secondsToTicks(forget));
    if (inContact) {
      return;
    }
    const apartFrom = this.alliesOutside(world, self);
    for (const team of TEAMS) {
      const member = this.firstOf(world, team);
      const middle = this.middleOf(world, team);
      // A team with nobody in it yet picks its first ground in contact anyway (`update`).
      if (member !== undefined && middle !== undefined) {
        this.grounds[team].meetContact(world, member, target, tick, middle, apartFrom);
      }
    }
  }

  /** Once a tick per team, by whichever of its soldiers decides first: forget the fallen, move on when it is time. */
  update(
    world: SimQueries,
    self: VehicleView,
    team: Team,
    target: VehicleView,
    tick: number,
  ): void {
    if (tick === this.lastTick[team]) {
      return;
    }
    this.lastTick[team] = tick;
    for (const id of [...this.members.keys()]) {
      if (world.vehicle(id) === undefined) {
        this.members.delete(id);
      }
    }
    const middle = this.inContact(tick) ? this.middleOf(world, team) : undefined;
    const rest = (): GroundSearch => ({
      otherTeam: this.hasTeam(other(team)) ? this.grounds[other(team)].place : undefined,
      apartFrom: this.alliesOutside(world, self),
      covered: this.covered(team),
    });
    this.grounds[team].update(world, self, target, tick, rest, middle);
  }

  /** How long contact lasts with the target out of sight: the base team's habit, or the flank's. */
  private forget(): number | undefined {
    return this.grounds.base.def.contact?.forget ?? this.grounds.flank.def.contact?.forget;
  }

  private teamMembers(world: SimQueries, team: Team): VehicleView[] {
    return [...this.members].flatMap(([id, member]) => {
      const soldier = member.team === team ? world.vehicle(id) : undefined;
      return soldier === undefined ? [] : [soldier];
    });
  }

  private firstOf(world: SimQueries, team: Team): VehicleView | undefined {
    return this.teamMembers(world, team)[0];
  }

  /** Where a team's soldiers are on average; undefined if it has none yet. */
  private middleOf(world: SimQueries, team: Team): Vec2 | undefined {
    const soldiers = this.teamMembers(world, team);
    if (soldiers.length === 0) {
      return undefined;
    }
    const sum = soldiers.reduce((total, { transform }) => total.add(transform.position), Vec2.ZERO);
    return sum.scale(1 / soldiers.length);
  }

  /** The base's first ground needs no cover; every other move waits for the other team to be shooting. */
  private covered(team: Team): boolean {
    const others = [...this.members.values()].filter((member) => member.team !== team);
    const opening = team === 'base' && this.grounds.base.place === undefined;
    return opening || others.length === 0 || others.some((member) => member.covering);
  }

  private hasTeam(team: Team): boolean {
    return [...this.members.values()].some((member) => member.team === team);
  }

  private alliesOutside(world: SimQueries, self: VehicleView): Vec2[] {
    return world
      .vehicles()
      .filter(({ id, faction }) => faction === self.faction && id !== self.id)
      .filter(({ id }) => !this.members.has(id))
      .map(({ transform }) => transform.position);
  }
}

const TEAMS: readonly Team[] = ['base', 'flank'];

function other(team: Team): Team {
  return team === 'base' ? 'flank' : 'base';
}
