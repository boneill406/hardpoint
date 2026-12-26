/** A point seen from above (u): `x` to the right, `z` forward (up the picture). */
export interface TopPoint {
  readonly x: number;
  readonly z: number;
}

/** The square a top view is drawn in, centered on a pivot, and how far its farthest point reaches. */
export interface TopFrame {
  /** Half the square's side (u): the farthest any point is from the pivot along x or z. */
  readonly half: number;
  /** The farthest any point is from the pivot (u), however the picture is turned. */
  readonly radius: number;
}

/**
 * The frame for a vehicle's picture from above (the hull compass, C10),
 * centered on its turret's pivot so the hull can turn under a turret that
 * stays put. Zero for no points.
 */
export function topViewFrame(points: readonly TopPoint[], pivot: TopPoint): TopFrame {
  let half = 0;
  let radius = 0;
  // A loop, not Math.max(...points): a model has thousands of corners.
  for (const { x, z } of points) {
    const dx = x - pivot.x;
    const dz = z - pivot.z;
    half = Math.max(half, Math.abs(dx), Math.abs(dz));
    radius = Math.max(radius, Math.hypot(dx, dz));
  }
  return { half, radius };
}

/**
 * How lit a face is seen from above, 0..1, from its normal's upward part
 * (`up`, −1..1, either winding): tops full, walls dimmer, so the shape reads.
 */
export function topShade(up: number): number {
  const DARKEST = 0.55;
  return DARKEST + (1 - DARKEST) * Math.min(1, Math.abs(up));
}
