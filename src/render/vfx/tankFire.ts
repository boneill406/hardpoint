import { Vec2 } from '../../sim/core/Vec2';
import { TANK_FIRE } from './effects';
import type { ScatterSpot } from './Scatter';

/** A vehicle on fire, as drawn this frame: its place and its hull's size (u). */
export interface BurningTank {
  readonly position: Vec2;
  readonly heading: number;
  readonly length: number;
  readonly width: number;
  /** 1: burning fully, falling to 0 as it dies down (`burnStrength`). */
  readonly strength: number;
}

/** How strongly a vehicle burns with `secondsLeft` to go: full, then dying down to nothing as it ends (P68). */
export function burnStrength(secondsLeft: number): number {
  return Math.min(1, Math.max(0, secondsLeft / TANK_FIRE.dieDown));
}

/**
 * Where flames start on a burning tank this frame: anywhere over its hull,
 * deck to roof (P49). As it dies down they get fewer and sink to the deck.
 */
export function flameSpots(tank: BurningTank, random: () => number = Math.random): ScatterSpot[] {
  const { spots, reach, heights } = TANK_FIRE;
  const forward = Vec2.fromHeading(tank.heading);
  const right = Vec2.fromHeading(tank.heading + Math.PI / 2);
  return Array.from({ length: spots }, () => {
    const along = (random() - 0.5) * tank.length * reach;
    const across = (random() - 0.5) * tank.width * reach;
    return {
      position: tank.position.add(forward.scale(along)).add(right.scale(across)),
      height: heights[0] + random() * (heights[1] - heights[0]) * tank.strength,
      radius: 0,
      chance: tank.strength,
    };
  });
}
