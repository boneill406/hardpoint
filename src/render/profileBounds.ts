/** A point of a side view (u): `x` forward, `y` up. */
export interface ProfilePoint {
  readonly x: number;
  readonly y: number;
}

/** The box around a side view's points, standing on the ground (y = 0) even if nothing touches it. */
export function profileBounds(points: readonly ProfilePoint[]): {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
} {
  // A loop, not Math.min(...points): a model has thousands of corners.
  let left = Infinity;
  let right = -Infinity;
  let bottom = 0;
  let top = 0;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  return points.length === 0
    ? { left: 0, bottom: 0, width: 0, height: 0 }
    : { left, bottom, width: right - left, height: top - bottom };
}
