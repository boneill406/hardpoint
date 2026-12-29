import type { Point3 } from './convexLoft';

/**
 * A place a decal goes: looked for along a line, from outside the vehicle
 * until it meets a surface, and laid flat on that (`addDecals`), so a spot
 * needn't know how each plate slopes. In the frame of the node it is on.
 */
export interface DecalSpot {
  readonly on: 'hull' | 'turret';
  readonly from: Point3;
  readonly toward: Point3;
  /** Which way its top points, near enough. */
  readonly up: Point3;
  /** Its side (u). */
  readonly size: number;
}

/** The same spot on both sides. */
export function sideDecals(
  on: DecalSpot['on'],
  at: { readonly height: number; readonly forward: number; readonly size: number },
): readonly DecalSpot[] {
  return [-1, 1].map((side) => ({
    on,
    from: [side * 2, at.height, at.forward],
    toward: [-side, 0, 0],
    up: [0, 1, 0],
    size: at.size,
  }));
}
