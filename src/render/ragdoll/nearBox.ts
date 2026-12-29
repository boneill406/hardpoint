import type { Vector3 } from '@babylonjs/core';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { toBabylonPosition, toBabylonRotationY } from '../coords';

/**
 * Whether `point` is within `reach` (u) of the box `box` standing on the
 * floor, turned `heading`, `height` tall: what may have lain on cover that goes.
 */
export function nearBox(
  point: Vector3,
  box: BoxDef,
  heading: number,
  height: number,
  reach: number,
): boolean {
  const off = point.subtract(toBabylonPosition(box.center));
  const turn = toBabylonRotationY(heading);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const across = off.x * cos - off.z * sin;
  const along = off.x * sin + off.z * cos;
  return (
    Math.abs(across) <= box.width / 2 + reach &&
    Math.abs(along) <= box.depth / 2 + reach &&
    point.y <= height + reach
  );
}
