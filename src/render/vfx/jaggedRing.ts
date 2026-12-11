/** One point of a jagged ring, relative to its centre: ground-plane x, z and a little height. */
export interface RingPoint {
  readonly x: number;
  readonly z: number;
  readonly height: number;
}

/**
 * `count` points round a circle of `radius`, each pushed in or out by up to
 * `jitter` and up or down a little, so the closed line looks like an electric
 * arc (the EMP ring; walker spike). Every third point strays further, for
 * sharper kinks. `random` gives 0 … 1 (pure, so it is tested with a fixed one).
 */
export function jaggedRing(
  count: number,
  radius: number,
  jitter: number,
  random: () => number,
): RingPoint[] {
  const points: RingPoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const kink = i % 3 === 0 ? 1.8 : 1;
    const r = radius + (random() * 2 - 1) * jitter * kink;
    points.push({
      x: Math.sin(angle) * r,
      z: Math.cos(angle) * r,
      height: (random() * 2 - 1) * jitter * 0.5,
    });
  }
  return points;
}
