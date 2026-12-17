import { Vec2 } from '../sim/core/Vec2';

/**
 * Turns a walker's move from "up the screen" (+z) to "where the camera faces"
 * (`heading`), so W walks forward in the chase and first-person views (spike).
 */
export function moveFacing(move: Vec2, heading: number): Vec2 {
  const ahead = Vec2.fromHeading(heading);
  const right = Vec2.fromHeading(heading + Math.PI / 2);
  return ahead.scale(move.z).add(right.scale(move.x));
}
