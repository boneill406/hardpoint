import type { EntityId } from '../core/Entity';
import type { SimQueries } from '../core/SimQueries';
import type { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { SquadAiDef } from './SquadAiDef';
import { TeamGround } from './TeamGround';

/** A squad fights as two teams: the base holds you with fire while the other goes round. */
export type Team = 'base' | 'flank';

interface Member {
  readonly team: Team;
  /** Where he is, or is heading. */
  spot: Vec2 | undefined;
  /** In place with the target in view: he covers the others while they move. */
  covering: boolean;
}

/**
 * What the soldiers of one squad share (infantry plan): each team's ground,
 * which spots are taken, and who is covering whom. Everything else each
 * soldier decides for himself. The base team opens fire first; then the other
 * moves to ground well round from it, and after that they take turns, one
 * moving only while the other shoots. Their controllers hold it between them;
 * it is changed only while they decide, in world order, so runs replay
 * identically.
 */
export class Squad {
  private readonly members = new Map<EntityId, Member>();
  private readonly grounds: Readonly<Record<Team, TeamGround>>;
  private readonly lastTick: Record<Team, number> = { base: -1, flank: -1 };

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

  report(id: EntityId, team: Team, spot: Vec2 | undefined, covering: boolean): void {
    this.members.set(id, { team, spot, covering });
  }

  /**
   * Covering fire: he may hide or move only while somebody else is shooting,
   * unless nobody else is left.
   */
  mayLeave(id: EntityId): boolean {
    const others = [...this.members].filter(([member]) => member !== id);
    return others.length === 0 || others.some(([, member]) => member.covering);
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
    this.grounds[team].update(world, self, target, tick, () => ({
      otherTeam: this.hasTeam(other(team)) ? this.grounds[other(team)].place : undefined,
      apartFrom: this.alliesOutside(world, self),
      covered: this.covered(team),
    }));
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

function other(team: Team): Team {
  return team === 'base' ? 'flank' : 'base';
}
