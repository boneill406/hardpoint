import type { LookRig } from './lookPose';

/**
 * How far from the tank (u) the ground is that shows at screen height `y`
 * (-1 bottom … 1 top), straight ahead; Infinity at the horizon and above. So
 * a lob set by hand lands level with the cursor.
 */
export function groundRange(rig: LookRig, y: number): number {
  const down = rig.pitch - Math.atan(y * Math.tan(rig.fov / 2));
  return down <= 0 ? Infinity : rig.ahead + rig.height / Math.tan(down);
}
