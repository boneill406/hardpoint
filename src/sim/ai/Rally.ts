import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { FollowStep, PathFollower } from './PathFollower';

/**
 * Where an AI with nobody to fight goes (Brendan, 2026-12-26: allies froze
 * between waves): behind the nearest player of its side, spread across.
 */
export const RALLY = {
  /** How far behind the player (u). */
  behind: 6,
  /** Between neighbors' places across the player's line (u). */
  spread: 2.5,
  /** Within this of its place it stops (u)… */
  arrive: 3,
  /** …and sets off again only once its place is this far (u). */
  leave: 7,
  /** Plans a fresh way at least this often (ticks): the player keeps moving. */
  replanTicks: 60,
} as const;

/** Its place behind the nearest player of its side, or undefined with none. */
export function rallyPoint(world: SimQueries, self: VehicleView): Vec2 | undefined {
  const here = self.transform.position;
  let leader: VehicleView | undefined;
  for (const other of world.vehicles()) {
    if (other.id === self.id || !other.piloted || other.faction !== self.faction) continue;
    if (
      leader === undefined ||
      here.distanceTo(other.transform.position) < here.distanceTo(leader.transform.position)
    ) {
      leader = other;
    }
  }
  if (leader === undefined) {
    return undefined;
  }
  const { position, heading } = leader.transform;
  const across = ((self.id % 5) - 2) * RALLY.spread;
  return position
    .add(Vec2.fromHeading(heading).scale(-RALLY.behind))
    .add(Vec2.fromHeading(heading + Math.PI / 2).scale(across));
}

/**
 * Keeps an AI on the move between fights, on its own controller's
 * `PathFollower`: to its place behind the nearest player of its side, and
 * after them as they go. Enemies have no player on their side, so they still
 * stand.
 */
export class Rally {
  private plannedAt = -Infinity;
  private planned: Vec2 | undefined;
  private resting = false;

  /** The step toward its place, or undefined: there already, or no player to follow. */
  step(
    tick: number,
    self: VehicleView,
    world: SimQueries,
    follower: PathFollower,
    onlyAheadClear?: () => boolean,
    wayBlocked?: (turn: number) => boolean,
  ): FollowStep | undefined {
    const goal = rallyPoint(world, self);
    const from = self.transform.position;
    const away = goal === undefined ? 0 : from.distanceTo(goal);
    if (goal === undefined || away <= RALLY.arrive || (this.resting && away < RALLY.leave)) {
      this.resting = goal !== undefined;
      this.stop(follower);
      return undefined;
    }
    this.resting = false;
    const stale = tick - this.plannedAt >= RALLY.replanTicks;
    if (this.planned === undefined || stale) {
      follower.setPath(world.findPath(from, goal, self.id) ?? [], from, false);
      this.planned = goal;
      this.plannedAt = tick;
    }
    const step = follower.update(self.transform, onlyAheadClear, wayBlocked);
    return step.status === 'driving' || step.status === 'unsticking' ? step : undefined;
  }

  /** A fight began: its own plans take over. */
  reset(): void {
    this.planned = undefined;
    this.plannedAt = -Infinity;
    this.resting = false;
  }

  private stop(follower: PathFollower): void {
    if (this.planned !== undefined) {
      follower.stop();
      this.planned = undefined;
    }
  }
}
