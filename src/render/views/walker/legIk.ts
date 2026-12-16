import type { Point3 } from '../tank/convexLoft';

/** A leg bent to reach: where its knee is, and where its ankle ended up. */
export interface LegPose {
  readonly knee: Point3;
  /** The ankle asked for, or as near to it as the leg reaches. */
  readonly ankle: Point3;
}

/** Never quite straight: a locked leg snaps as it bends again. */
const MAX_STRETCH = 0.995;

/**
 * Two-bone IK (plan step 3): the knee of a leg from `hip` to `ankle` whose
 * bones are `thigh` and `shin` long. The two lengths leave the knee anywhere
 * on a circle round the hip–ankle line; `bendToward` picks the point.
 */
export function bendLeg(
  hip: Point3,
  ankle: Point3,
  thigh: number,
  shin: number,
  bendToward: Point3,
): LegPose {
  const gap = minus(ankle, hip);
  const distance = length(gap);
  const along = distance < 1e-6 ? ([0, -1, 0] as const) : times(gap, 1 / distance);
  const reach = Math.min((thigh + shin) * MAX_STRETCH, Math.max(Math.abs(thigh - shin), distance));
  // How far down the line the knee is (law of cosines), then how far out from it.
  const down = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, thigh * thigh - down * down));
  const side = unit(minus(bendToward, times(along, dot(bendToward, along))));
  return {
    knee: plus(hip, plus(times(along, down), times(side, out))),
    ankle: plus(hip, times(along, reach)),
  };
}

const plus = (a: Point3, b: Point3): Point3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Point3, s: number): Point3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Point3, b: Point3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Point3): number => Math.hypot(...a);
const unit = (a: Point3): Point3 => times(a, 1 / Math.max(1e-9, length(a)));
