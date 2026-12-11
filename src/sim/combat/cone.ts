import { angleDelta } from '../core/angles';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { HullDef } from '../vehicles/VehicleDef';
import { closestPointOnHull } from './splash';

/** A flamer's cone (`WeaponDef.cone`): `range` u from the nozzle, `angle` rad wide, centered on `heading`. */
export interface Cone {
  readonly nozzle: Vec2;
  readonly heading: number;
  readonly range: number;
  readonly angle: number;
}

/** Rays sampled across the cone, edge to edge. */
const RAYS = 5;
/** Spacing of samples along each ray (u). */
const STEP = 0.25;

/** Whether `point` lies inside the cone (within range, within half the angle of its center line). */
export function insideCone(cone: Cone, point: Vec2): boolean {
  const offset = point.sub(cone.nozzle);
  const distance = offset.length();
  if (distance > cone.range) {
    return false;
  }
  if (distance < 1e-6) {
    return true;
  }
  return Math.abs(angleDelta(cone.heading, offset.heading())) <= cone.angle / 2 + 1e-9;
}

/**
 * A point of the hull inside the cone, the nearest such to the nozzle that the
 * samples find; undefined if the hull is clear of it. Samples points along
 * rays across the cone and takes the hull's closest point to each: a hull
 * touching the cone anywhere has a closest point inside it near one of them.
 * Testing only the hull's nearest point to the nozzle missed tanks the flame
 * plainly covered (Brendan: it passed over them).
 */
export function hullInCone(hull: HullDef, transform: Transform, cone: Cone): Vec2 | undefined {
  let best: Vec2 | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let ray = 0; ray < RAYS; ray++) {
    const heading = cone.heading + cone.angle * (ray / (RAYS - 1) - 0.5);
    const direction = Vec2.fromHeading(heading);
    for (let along = STEP; along <= cone.range + 1e-9; along += STEP) {
      const sample = cone.nozzle.add(direction.scale(along));
      const touch = closestPointOnHull(hull, transform, sample);
      const distance = touch.distanceTo(cone.nozzle);
      if (distance < bestDistance && insideCone(cone, touch)) {
        best = touch;
        bestDistance = distance;
      }
    }
  }
  return best;
}
