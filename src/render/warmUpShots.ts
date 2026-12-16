import { Projectile } from '../sim/combat/Projectile';
import { Vec2 } from '../sim/core/Vec2';
import { LIGHT_CANNON, MACHINE_GUN } from '../sim/defs/weapons';

/** One shot of each kind the slice fires, in flight but in no simulation, for `Renderer.warmUp` to draw. */
export function warmUpShots(): Projectile[] {
  return [LIGHT_CANNON, MACHINE_GUN].map((weapon, i) => {
    const shot = new Projectile(Vec2.ZERO, 0, weapon, 0);
    // No world to number it, and views are kept by id.
    shot.assignId(i + 1);
    // Off the muzzle, or it has no streak behind it to draw.
    shot.step(1 / 60, () => undefined);
    return shot;
  });
}
