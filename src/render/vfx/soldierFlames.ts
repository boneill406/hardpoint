import { Vec2 } from '../../sim/core/Vec2';
import type { BurningSoldier } from '../views/infantry/FallenSoldiers';
import { SOLDIER_FIRE } from './effects';
import type { DrawnPatch } from './FireGlows';
import type { ScatterSpot } from './Scatter';

/** Where flames start on a burning soldier this frame: here and there on his body, fewer as it dies down. */
export function soldierFlames(
  { points, strength }: BurningSoldier,
  random: () => number = Math.random,
): ScatterSpot[] {
  const tries = Math.ceil(SOLDIER_FIRE.flames);
  return Array.from({ length: tries }, () => points[Math.floor(random() * points.length)]).flatMap(
    (point) =>
      point === undefined
        ? []
        : [
            {
              position: new Vec2(point.x, point.z),
              height: Math.max(0.04, point.y),
              radius: 0.04,
              chance: (SOLDIER_FIRE.flames / tries) * strength,
            },
          ],
  );
}

/** The light he casts on the floor, under his middle. */
export function soldierGlow({ points, strength }: BurningSoldier): DrawnPatch {
  const sum = points.reduce((total, { x, z }) => total.add(new Vec2(x, z)), Vec2.ZERO);
  const { radius, strength: full } = SOLDIER_FIRE.glow;
  return {
    position: sum.scale(1 / Math.max(1, points.length)),
    radius,
    strength: full * strength,
  };
}
