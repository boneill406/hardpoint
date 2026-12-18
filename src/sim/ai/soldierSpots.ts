import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import { coverNear } from './CoverSpots';
import { inFire } from './fireSense';
import { laneClear } from './friendlyLines';
import type { Squad, Team } from './Squad';

/** Candidates: this many directions on rings this far apart (u) round the team's place. */
const DIRECTIONS = 10;
const RING_STEP = 1.2;
/** Cover within this (u) of the edge of a cell he can stand in... */
const COVER_RADIUS = 1;
/** ...is worth this much extra walking (u). */
const COVER_BONUS = 3;
const PATH_CHECKS = 4;
/** Changing places, the new one is at least this far off (u): he shouldn't be where you last aimed. */
const MIN_SHIFT = 1.5;

/**
 * Where one soldier should shoot from (infantry plan): near his team's place
 * (or `around` somewhere else), apart from the others' spots, in sight and
 * range of the target, beside cover if he can. Cheapest walk wins.
 * `shifting`: somewhere other than here.
 */
export function chooseSoldierSpot(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  squad: Squad,
  team: Team,
  maxRange: number,
  shifting: boolean,
  around: Vec2 | undefined = squad.anchorOf(team),
): Vec2 | undefined {
  const grid = world.footGrid;
  if (grid === undefined || around === undefined) {
    return undefined;
  }
  const { leash, spacing, minRange } = squad.defOf(team);
  const at = target.transform.position;
  const here = self.transform.position;
  const taken = squad.spotsBut(self.id);
  const sight = { viewer: self.id, target: target.id };
  const scored: { spot: Vec2; cost: number }[] = [];
  for (const spot of pointsAround(around, leash)) {
    const distance = spot.distanceTo(at);
    const usable =
      distance >= minRange &&
      distance <= maxRange &&
      (!shifting || spot.distanceTo(here) >= MIN_SHIFT) &&
      grid.isOpenAt(spot) &&
      taken.every((other) => other.distanceTo(spot) >= spacing) &&
      laneClear(spot, at, taken) &&
      !inFire(world, spot) &&
      world.lineOfSight(spot, at, sight);
    if (usable) {
      const bonus = coverNear(grid, spot, COVER_RADIUS) ? COVER_BONUS : 0;
      scored.push({ spot, cost: spot.distanceTo(here) - bonus });
    }
  }
  // Stable sort: ties keep sampling order.
  scored.sort((a, b) => a.cost - b.cost);
  return scored
    .slice(0, PATH_CHECKS)
    .find(({ spot }) => world.findPath(here, spot, self.id) !== undefined)?.spot;
}

/** `center`, then rings 1.2 u apart round it out to `reach`, each turned a little from the last. */
export function pointsAround(center: Vec2, reach: number): Vec2[] {
  const points = [center];
  for (let radius = RING_STEP; radius <= reach + 1e-9; radius += RING_STEP) {
    for (let i = 0; i < DIRECTIONS; i++) {
      const heading = (2 * Math.PI * (i + radius)) / DIRECTIONS;
      points.push(center.add(Vec2.fromHeading(heading).scale(radius)));
    }
  }
  return points;
}
