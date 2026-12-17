import type { Fire, SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/** Keeps this far (u) from the edge of burning ground. */
const FIRE_MARGIN = 0.6;
/** ...and this far beyond the reach of an enemy's flamethrower. */
const FLAMER_MARGIN = 1.2;
/** Ways out looked at, and how far along each (u). */
const WAYS = 12;
const STRIDES = [0.8, 1.6];

/** Burning ground too close to `point` to stand there. */
export function inFire(world: SimQueries, point: Vec2): boolean {
  return world
    .fires()
    .some(({ center, radius }) => center.distanceTo(point) < radius + FIRE_MARGIN);
}

/** In reach of `enemy`'s flamethrower, if it has one. */
export function inFlamerReach(enemy: VehicleView, point: Vec2): boolean {
  const { flameRange } = enemy;
  return flameRange > 0 && enemy.transform.position.distanceTo(point) < flameRange + FLAMER_MARGIN;
}

/**
 * Which way to run from fire, or from a flamethrower: the way that leaves the
 * most room between him and it. Undefined with nowhere to go.
 */
export function wayOut(
  world: SimQueries,
  self: VehicleView,
  enemy?: VehicleView,
  fires: readonly Fire[] = world.fires(),
): Vec2 | undefined {
  const here = self.transform.position;
  const grid = world.footGrid;
  const reach = enemy?.flameRange ?? 0;
  const room = (point: Vec2): number =>
    Math.min(
      ...fires.map(({ center, radius }) => center.distanceTo(point) - radius - FIRE_MARGIN),
      enemy !== undefined && reach > 0
        ? enemy.transform.position.distanceTo(point) - reach - FLAMER_MARGIN
        : Number.POSITIVE_INFINITY,
    );
  let best: Vec2 | undefined;
  let most = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < WAYS; i++) {
    const way = Vec2.fromHeading((2 * Math.PI * i) / WAYS);
    const stops = STRIDES.map((stride) => here.add(way.scale(stride)));
    if (grid !== undefined && !stops.every((stop) => grid.isOpenAt(stop))) {
      continue;
    }
    // Near and far count alike: not through one fire to get away from another.
    const worth = stops.reduce((sum, stop) => sum + Math.min(room(stop), 3), 0);
    if (worth > most) {
      best = way;
      most = worth;
    }
  }
  return best;
}
