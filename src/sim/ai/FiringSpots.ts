import type { SimQueries } from '../core/SimQueries';
import { angleDelta } from '../core/angles';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';
import type { EngageDef } from './AiDef';
import { coverNear } from './CoverSpots';
import type { NavGrid } from './NavGrid';

/** What choosing a spot needs of how an enemy fights: tanks and squads share it. */
export type SpotDef = Pick<
  EngageDef,
  | 'rings'
  | 'samplesPerRing'
  | 'allySpacing'
  | 'allyPenalty'
  | 'coverRadius'
  | 'coverBonus'
  | 'minMove'
  | 'flank'
>;

/** Extra rules for one search. */
export interface SpotSearch {
  /** Reposition: prefer spots next to cover, and move at least `minMove`. */
  readonly repositioning: boolean;
  /** Spots next to cover are worth more the first time too, not only when repositioning. */
  readonly preferCover?: boolean;
  /** Where not to crowd; its own side's vehicles when left out. */
  readonly apartFrom?: readonly Vec2[];
  /** Where an ally has the target pinned from (`pinnedFrom`): prefer spots well round from it. */
  readonly pinnedFrom?: Vec2 | undefined;
}

/** How many of the best-scored spots get a real path check before giving up. */
const PATH_CHECKS = 6;

/**
 * Picks where an AI tank should fight from (M4 plan D8): a reachable, open
 * spot on a ring around the target with line of sight to it. Cheapest wins:
 * distance from the tank, plus penalties near allies (spread out) and on
 * the side an ally already covers (flank it, M7-2b1b), minus a bonus
 * next to cover when repositioning. Equal scores keep sampling order,
 * so the choice is deterministic without a random draw.
 */
export function chooseFiringSpot(
  world: SimQueries,
  self: VehicleView,
  target: VehicleView,
  def: SpotDef,
  search: SpotSearch,
): Vec2 | undefined {
  const grid = self.def.infantry === undefined ? world.navGrid : world.footGrid;
  if (grid === undefined) {
    return undefined;
  }
  const allies =
    search.apartFrom ??
    world
      .vehicles()
      .filter((vehicle) => vehicle.id !== self.id && vehicle.faction === self.faction)
      .filter((vehicle) => vehicle.def.infantry === undefined)
      .map((vehicle) => vehicle.transform.position);
  const here = self.transform.position;
  const scored: { spot: Vec2; cost: number }[] = [];
  for (const spot of candidates(target.transform.position, def)) {
    if (!grid.isOpenAt(spot)) {
      continue;
    }
    if (search.repositioning && spot.distanceTo(here) < def.minMove) {
      continue;
    }
    const sight = { viewer: self.id, target: target.id };
    if (!world.lineOfSight(spot, target.transform.position, sight)) {
      continue;
    }
    const flank = flankCost(spot, target.transform.position, def, search.pinnedFrom);
    scored.push({ spot, cost: cost(spot, here, allies, grid, def, search) + flank });
  }
  // Stable sort: ties keep sampling order.
  scored.sort((a, b) => a.cost - b.cost);
  for (const { spot } of scored.slice(0, PATH_CHECKS)) {
    if (world.findPath(here, spot, self.id) !== undefined) {
      return spot;
    }
  }
  return undefined;
}

/** Points on each ring around the target, starting due +z and going clockwise. */
function candidates(center: Vec2, def: SpotDef): Vec2[] {
  const points: Vec2[] = [];
  for (const radius of def.rings) {
    for (let i = 0; i < def.samplesPerRing; i++) {
      const heading = (2 * Math.PI * i) / def.samplesPerRing;
      points.push(center.add(Vec2.fromHeading(heading).scale(radius)));
    }
  }
  return points;
}

function cost(
  spot: Vec2,
  here: Vec2,
  allies: readonly Vec2[],
  grid: NavGrid,
  def: SpotDef,
  search: SpotSearch,
): number {
  let total = spot.distanceTo(here);
  total += allyCost(spot, allies, def);
  const wantsCover = search.repositioning || search.preferCover === true;
  if (wantsCover && coverNear(grid, spot, def.coverRadius)) {
    total -= def.coverBonus;
  }
  return total;
}

/** The penalty for crowding an ally. */
export function allyCost(spot: Vec2, allies: readonly Vec2[], def: SpotDef): number {
  return allies.some((ally) => ally.distanceTo(spot) < def.allySpacing) ? def.allyPenalty : 0;
}

/** Full penalty in the pinning ally's own direction, easing to none at `flank.angle` round from it. */
export function flankCost(
  spot: Vec2,
  target: Vec2,
  def: SpotDef,
  pinnedFrom: Vec2 | undefined,
): number {
  const { penalty, angle } = def.flank;
  if (pinnedFrom === undefined || penalty === 0) {
    return 0;
  }
  const pinner = pinnedFrom.sub(target).heading();
  const round = Math.abs(angleDelta(pinner, spot.sub(target).heading()));
  return penalty * Math.max(0, 1 - round / angle);
}
