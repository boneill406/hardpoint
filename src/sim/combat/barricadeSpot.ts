import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { BarricadeDeployDef } from './WeaponDef';

/** Where a tank's barricade is to go: from the turret pivot, along the aim, past everything the tank reaches. */
export interface BarricadeOrigin {
  /** The turret pivot. */
  readonly pivot: Vec2;
  /** The turret's heading: the barricade stands square to it. */
  readonly heading: number;
  /** How far the tank (hull or barrel) reaches from the pivot, in any direction (u). */
  readonly reach: number;
}

/** Whether a circle of `radius` swept from `from` to `to` touches anything that counts (not the tank itself). */
export type SweepBlocked = (from: Vec2, to: Vec2, radius: number) => boolean;

/**
 * Where a tank's barricade stands (walker spike; Brendan): ahead along its
 * turret's aim, `gap` u past anything the tank reaches, square to the aim, so
 * it shields whatever you're shooting at. Undefined when anything (walls,
 * cover, tanks, barrels) is in the way: a circle as thick as the barricade is
 * swept from the pivot to its center, then out to each end. The deployer then
 * doesn't fire (`DeployBlocked`).
 */
export function barricadeSpot(
  origin: BarricadeOrigin,
  deploy: BarricadeDeployDef,
  blocked: SweepBlocked,
): Transform | undefined {
  const { pivot, heading, reach } = origin;
  const radius = deploy.depth / 2;
  const center = pivot.add(Vec2.fromHeading(heading).scale(reach + deploy.gap + radius));
  const across = Vec2.fromHeading(heading + Math.PI / 2).scale(deploy.width / 2 - radius);
  const sweeps: readonly (readonly [Vec2, Vec2])[] = [
    [pivot, center],
    [center, center.add(across)],
    [center, center.sub(across)],
  ];
  for (const [from, to] of sweeps) {
    if (blocked(from, to, radius)) {
      return undefined;
    }
  }
  return { position: center, heading };
}
