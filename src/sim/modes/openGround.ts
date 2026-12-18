import type { Arena } from '../arena/Arena';
import type { Prop } from '../arena/Prop';
import { closestPointOnHull } from '../combat/splash';
import type { Vec2 } from '../core/Vec2';
import type { Vehicle } from '../vehicles/Vehicle';

/** A soldier (0.25 u round) needs this much room (u) from walls, cover and hulls to be put down. */
const ROOM = 0.4;

/**
 * Where a soldier may be put down (P2b): on the floor, clear of the walls,
 * of every prop standing and of every vehicle's hull (not other soldiers,
 * who pass through him). Built from what a mode has, so placing a squad
 * needs no foot grid.
 */
export function openGround(
  arena: Arena,
  props: readonly Prop[],
  vehicles: readonly Vehicle[],
): (point: Vec2) => boolean {
  const hulls = vehicles.filter((vehicle) => vehicle.infantry === undefined);
  return (point) =>
    arena.contains(point) &&
    arena.walls.every(({ center, width, depth }) => {
      const transform = { position: center, heading: 0 };
      return clear(closestPointOnHull({ width, length: depth }, transform, point), point);
    }) &&
    props.every(({ size, transform }) => {
      const hull = { width: size.width, length: size.depth };
      return clear(closestPointOnHull(hull, transform, point), point);
    }) &&
    hulls.every(({ def, transform }) =>
      clear(closestPointOnHull(def.hull, transform, point), point),
    );
}

function clear(nearest: Vec2, point: Vec2): boolean {
  return nearest.distanceTo(point) >= ROOM;
}
