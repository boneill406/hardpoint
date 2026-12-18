import { MUZZLE_EASE, muzzleExit, type MuzzlePose } from '../render/views/muzzlePose';
import { arcHeight } from '../sim/combat/landing';
import type { LobPreview } from '../sim/core/Simulation';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import type { Vec2 } from '../sim/core/Vec2';

/** The floor's extent: ±halfWidth on x, ±halfDepth on z (the arena's walls' inner faces). */
export interface FloorBounds {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/**
 * Where the pad aims with nothing locked (P6, Brendan): `range` u out from
 * `from` along `direction`, stopped `margin` u inside the walls, so the
 * crosshair never sits past the arena. Only walls stop it, not cover or tanks
 * (the aim line shows those). `direction` need not be normalized.
 */
export function rangedAimPoint(
  from: Vec2,
  direction: Vec2,
  range: number,
  bounds: FloorBounds,
  margin = 0.5,
): Vec2 {
  const unit = direction.normalize();
  const limitX = bounds.halfWidth - margin;
  const limitZ = bounds.halfDepth - margin;
  let reach = range;
  reach = Math.min(reach, distanceToEdge(from.x, unit.x, limitX));
  reach = Math.min(reach, distanceToEdge(from.z, unit.z, limitZ));
  return from.add(unit.scale(Math.max(0, reach)));
}

/** How far along one axis (`along` per unit of travel) until `at` reaches ±`limit`. */
function distanceToEdge(at: number, along: number, limit: number): number {
  if (along > 1e-9) {
    return (limit - at) / along;
  }
  if (along < -1e-9) {
    return (-limit - at) / along;
  }
  return Number.POSITIVE_INFINITY;
}

/** What the aim line needs to know about one fitted weapon. */
export interface AimWeapon {
  readonly slot: WeaponSlot;
  /** Places something rather than shooting (mines, sentries, barricades, smoke): no line. */
  readonly places: boolean;
  /** Lobbed (`projectile.arc`): drawn as its own arc. */
  readonly lobbed: boolean;
  /** Carried apart from the others (a walker's arm, `HardpointDef.convergeFrom`): gets a line of its own. */
  readonly apart?: boolean;
}

/** One line to draw: a straight one shared by every direct-fire weapon, or one lobbed weapon's arc. */
export interface AimLinePlan {
  readonly lobbed: boolean;
  /** The triggers it is for, in fitted order (their buttons tag the line). */
  readonly slots: readonly WeaponSlot[];
}

/**
 * Which aim lines the pad draws (P6b, Brendan): one per lobbed weapon (each
 * flies its own arc), plus one straight line for all the direct-fire ones
 * (their muzzles sit side by side, so separate lines would lie on top of each
 * other), except guns carried wide apart, which get their own (P48). Placing
 * weapons get none. At most one line per trigger, so never
 * more than three, whatever is fitted.
 */
export function aimLinePlan(weapons: readonly AimWeapon[]): AimLinePlan[] {
  const aiming = weapons.filter((weapon) => !weapon.places);
  const direct = aiming
    .filter((weapon) => !weapon.lobbed && weapon.apart !== true)
    .map((weapon) => weapon.slot);
  const lines: AimLinePlan[] = direct.length > 0 ? [{ lobbed: false, slots: direct }] : [];
  for (const weapon of aiming) {
    if (weapon.lobbed || weapon.apart === true) {
      lines.push({ lobbed: weapon.lobbed, slots: [weapon.slot] });
    }
  }
  return lines;
}

/** One point of a drawn arc: where on the ground, and how high above it. */
export interface ArcPoint {
  readonly point: Vec2;
  readonly height: number;
}

/**
 * A lobbed shot's drawn arc (P6b): `samples` + 1 points along the sim's own
 * flight (`Simulation.lobPreview` and `arcHeight`), so it matches the shell,
 * starting like it from the gun's muzzle as drawn (`muzzle`, P35).
 */
export function arcPoints(preview: LobPreview, muzzle?: MuzzlePose, samples = 16): ArcPoint[] {
  const points: ArcPoint[] = [];
  const rise = muzzle === undefined ? 0 : muzzle.height - preview.shape.launchHeight;
  const flight = preview.landing.sub(preview.origin);
  const back =
    flight.length() > 0 ? flight.scale(-(muzzle?.setback ?? 0) / flight.length()) : flight;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    // As `ProjectileView` draws the shell: a lobbing gun is tipped to the arc, so it leaves along it.
    const exit = muzzleExit(rise, 0, t, MUZZLE_EASE.lobbed);
    points.push({
      point: preview.origin.lerp(preview.landing, t).add(back.scale(exit.left)),
      height: arcHeight(preview.shape, t) + exit.rise,
    });
  }
  return points;
}
