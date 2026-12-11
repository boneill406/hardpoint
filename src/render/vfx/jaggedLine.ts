/** A point in 3D: x and z on the ground plane, y up. */
export interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * `count` points (at least 2) from `from` to `to`, the inner ones pushed off
 * the straight line by up to `jitter` in each direction, so the line looks
 * like a spark arc (EMP arcs over a disabled tank; walker spike). The ends
 * stay put. `random` gives 0 … 1 (pure, so it is tested with a fixed one).
 */
export function jaggedLine(
  from: Point3,
  to: Point3,
  count: number,
  jitter: number,
  random: () => number,
): Point3[] {
  const points: Point3[] = [];
  const steps = Math.max(1, count - 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const end = i === 0 || i === steps;
    const off = (): number => (end ? 0 : (random() * 2 - 1) * jitter);
    points.push({
      x: from.x + (to.x - from.x) * t + off(),
      y: from.y + (to.y - from.y) * t + off(),
      z: from.z + (to.z - from.z) * t + off(),
    });
  }
  return points;
}
