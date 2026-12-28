import type { SimQueries } from '../core/SimQueries';
import { Vec2 } from '../core/Vec2';
import type { VehicleView } from '../vehicles/VehicleView';

/** Of the hull's width, the probe's radius: just under half, so brushing along a wall doesn't count. */
const PROBE_WIDTH = 0.45;

/** Below this forward speed (u/s) the turn-rate cap is taken at this speed, not divided by nothing. */
const SLOWEST = 0.1;

/**
 * Whether driving on with this turn input would put a wheeled vehicle's nose
 * into cover within `reach` of it (playtest E14). Wheels can't pivot clear:
 * at its tightest the scout's arc is 1.8 u round, so a crate it is already
 * turning toward gets hit however hard it steers. The check sweeps a circle
 * most of the hull's width along that arc. Soldiers don't count, as the
 * vehicle drives through them; nor does anything for a vehicle not on wheels.
 */
export function arcBlocked(
  world: SimQueries,
  self: VehicleView,
  turn: number,
  reach: number,
): boolean {
  const locomotion = self.def.locomotion;
  if (locomotion.kind !== 'wheeled') {
    return false;
  }
  const { position, heading } = self.transform;
  const { length, width } = self.def.hull;
  const radius = width * PROBE_WIDTH;
  const speed = Math.max(Math.abs(self.linearVelocity.dot(Vec2.fromHeading(heading))), SLOWEST);
  const tightest = Math.min(1 / locomotion.turnRadius, locomotion.turnRate / speed);
  const curvature = Math.max(-1, Math.min(1, turn)) * tightest;
  const distance = length / 2 + reach - radius;
  const middle = alongArc(position, heading, curvature, distance / 2);
  const end = alongArc(position, heading, curvature, distance);
  return (
    hitsCover(world, self, position, middle, radius) || hitsCover(world, self, middle, end, radius)
  );
}

/** Whether there is cover within `reach` of its tail, straight back. */
export function rearBlocked(world: SimQueries, self: VehicleView, reach: number): boolean {
  const { position, heading } = self.transform;
  const { length, width } = self.def.hull;
  const radius = width * PROBE_WIDTH;
  const back = position.add(Vec2.fromHeading(heading).scale(-(length / 2 + reach - radius)));
  return hitsCover(world, self, position, back, radius);
}

function hitsCover(
  world: SimQueries,
  self: VehicleView,
  from: Vec2,
  to: Vec2,
  radius: number,
): boolean {
  if (world.firstHitPoint(from, to, radius, self.id) === undefined) {
    return false;
  }
  return world.firstVehicleHit(from, to, radius, self.id)?.def.infantry === undefined;
}

/**
 * Where `distance` along an arc of this curvature (1/u, positive = clockwise
 * from above, as headings turn) from `from`, heading `heading`, lies.
 */
export function alongArc(from: Vec2, heading: number, curvature: number, distance: number): Vec2 {
  if (Math.abs(curvature) < 1e-6) {
    return from.add(Vec2.fromHeading(heading).scale(distance));
  }
  const after = heading + curvature * distance;
  return from.add(
    new Vec2(
      (Math.cos(heading) - Math.cos(after)) / curvature,
      (Math.sin(after) - Math.sin(heading)) / curvature,
    ),
  );
}
