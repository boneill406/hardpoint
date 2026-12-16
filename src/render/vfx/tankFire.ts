import { Vec2 } from '../../sim/core/Vec2';
import { TANK_FIRE } from './effects';
import type { ScatterSpot } from './Scatter';

/** A vehicle on fire, as drawn this frame: its place and its hull's size (u). */
export interface BurningTank {
  readonly position: Vec2;
  readonly heading: number;
  readonly length: number;
  readonly width: number;
}

/** Where flames start on a burning tank this frame: anywhere over its hull, deck to roof (P49). */
export function flameSpots(tank: BurningTank, random: () => number = Math.random): ScatterSpot[] {
  const { spots, reach, heights } = TANK_FIRE;
  const forward = Vec2.fromHeading(tank.heading);
  const right = Vec2.fromHeading(tank.heading + Math.PI / 2);
  return Array.from({ length: spots }, () => {
    const along = (random() - 0.5) * tank.length * reach;
    const across = (random() - 0.5) * tank.width * reach;
    return {
      position: tank.position.add(forward.scale(along)).add(right.scale(across)),
      height: heights[0] + random() * (heights[1] - heights[0]),
      radius: 0,
      chance: 1,
    };
  });
}
