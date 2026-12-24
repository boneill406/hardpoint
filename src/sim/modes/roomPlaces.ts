import type { Arena } from '../arena/Arena';
import type { RoomDef } from '../arena/FloorDef';
import type { Prop } from '../arena/Prop';
import { closestPointOnHull } from '../combat/splash';
import type { Rng } from '../core/Rng';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { Vehicle } from '../vehicles/Vehicle';
import type { EnemyDef, SpawnSlotsDef } from './WaveDef';

/** Spots are tried on a grid this fine (u). */
const STEP = 1;
/** Room (u) beyond a vehicle's half-diagonal kept clear of walls, cover and hulls. */
const MARGIN = 0.5;

/** What is already standing that a spot must keep clear of. */
export interface Standing {
  readonly arena: Arena;
  readonly props: readonly Prop[];
  readonly vehicles: readonly Vehicle[];
}

/**
 * Where each of a room's enemies stands when its doors shut (room arrivals
 * plan D2): inside the room by `slots.inset`, clear of walls, cover, doors and
 * hulls by its own half-diagonal and a margin, at least
 * `slots.playerDistance` from the player and `slots.clearance` from each
 * other, picked with `rng` from the farther half of the spots left, facing
 * the player. Undefined for an enemy with no room for it anywhere.
 */
export function roomPlaces(
  rng: Rng,
  room: RoomDef,
  enemies: readonly Pick<EnemyDef, 'vehicle'>[],
  player: Vec2,
  standing: Standing,
  slots: Pick<SpawnSlotsDef, 'inset' | 'clearance' | 'playerDistance'>,
): (Transform | undefined)[] {
  const grid = gridOf(room, slots.inset);
  const taken: Vec2[] = [];
  return enemies.map(({ vehicle }) => {
    const reach = Math.hypot(vehicle.hull.length, vehicle.hull.width) / 2 + MARGIN;
    const free = grid.filter(
      (point) =>
        point.distanceTo(player) >= slots.playerDistance &&
        taken.every((other) => other.distanceTo(point) >= slots.clearance) &&
        isClear(point, reach, standing),
    );
    const position = pickFar(rng, free, player);
    if (position === undefined) {
      return undefined;
    }
    taken.push(position);
    return { position, heading: player.sub(position).heading() };
  });
}

/** Grid points inside the room, `inset` in from its walls, centered on it. */
function gridOf(room: RoomDef, inset: number): Vec2[] {
  const halfX = Math.floor((room.width / 2 - inset) / STEP);
  const halfZ = Math.floor((room.depth / 2 - inset) / STEP);
  const points: Vec2[] = [];
  for (let i = -halfX; i <= halfX; i++) {
    for (let j = -halfZ; j <= halfZ; j++) {
      points.push(room.center.add(new Vec2(i * STEP, j * STEP)));
    }
  }
  return points;
}

/** Nothing within `reach` of `point`: walls, props (cover, doors, wrecks), hulls. */
function isClear(point: Vec2, reach: number, { arena, props, vehicles }: Standing): boolean {
  const near = (nearest: Vec2): boolean => nearest.distanceTo(point) < reach;
  return (
    arena.contains(point) &&
    !arena.walls.some(({ center, width, depth }) =>
      near(closestPointOnHull({ width, length: depth }, { position: center, heading: 0 }, point)),
    ) &&
    !props.some(({ size, transform }) =>
      near(closestPointOnHull({ width: size.width, length: size.depth }, transform, point)),
    ) &&
    !vehicles.some(({ def, transform }) => near(closestPointOnHull(def.hull, transform, point)))
  );
}

/** A random one of the farther half of `points` from `player`. */
function pickFar(rng: Rng, points: readonly Vec2[], player: Vec2): Vec2 | undefined {
  const byDistance = [...points].sort((a, b) => b.distanceTo(player) - a.distanceTo(player));
  const far = byDistance.slice(0, Math.ceil(byDistance.length / 2));
  return far.length === 0 ? undefined : rng.pick(far);
}
