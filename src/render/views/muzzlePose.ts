import { clamp } from '../../sim/core/scalar';
import { lobApex } from '../../sim/combat/landing';
import type { GunModel, WeaponDef } from '../../sim/combat/WeaponDef';
import type { WeaponMount } from '../../sim/combat/WeaponMount';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import type { HardpointDef, VehicleDef } from '../../sim/vehicles/VehicleDef';
import { HULL } from './tank/bodies/hullHeights';

/**
 * Where a gun's muzzle is drawn (P34, P35), against where the sim's shots
 * start. The sim is flat and its barrels are level, so it knows neither the
 * height nor the tilt; flashes, shots and trails start here instead.
 */
export interface MuzzlePose {
  /** Above the floor (u). */
  readonly height: number;
  /** How far (u) a tilted gun's tip is drawn behind the sim's muzzle. */
  readonly setback: number;
  /** How far up (rad) the gun points: which way its muzzle burst goes (P46). */
  readonly pitch: number;
  /**
   * How far behind the muzzle (u) a tube is open at its back: a shoulder
   * rocket's exhaust comes out there, behind the man, not in his face (P1).
   * Left out, at the muzzle (a missile pod).
   */
  readonly backblast?: number;
}

/** Pods ride this much (u) above the gun's axis, so the turret's front doesn't hide them from above. */
export const POD_LIFT = 0.1;
const LIFTED: readonly GunModel[] = ['missile-pod', 'light-missile-pod', 'swarm-launcher'];

/** Height (u) of a walker's arm guns, and of a sentry's one. */
export const WALKER_GUN_HEIGHT = 0.85;
export const SENTRY_GUN_HEIGHT = 0.82;

/** Above the floor (u): the hull's and the turret's origins, as `PrimitiveTankModel` places them. */
const HULL_ORIGIN = HULL.bodyBottom + HULL.bodyHeight / 2;
const TURRET_ORIGIN = HULL.bodyBottom + HULL.bodyHeight + HULL.deckThickness;
/** Where something thrown from the turret leaves it (`launchFrom: 'turret'`, the EMP): the roof. */
const ROOF = { tank: 1.05, walker: 1.6 };

/**
 * How far from the gun a shot leaves its drawn muzzle for the sim's path
 * (P34): u for a straight shot, a fraction of the flight for a lobbed one.
 */
export const MUZZLE_EASE = { straight: 5, lobbed: 0.5 };

/** Steepest a gun tips up (rad); past it a mortar would stand on its own breech. */
const MAX_PITCH = 1.2;
/** How fast a gun tips to a new pitch (per s): quick, but not a snap when the aim jumps. */
const PITCH_RATE = 14;

/**
 * The height (u) the axis of `weapon`'s shots is drawn at, with the gun level.
 * Not a soldier's: his is how he holds it (`HOLDS`, `InfantryView`).
 */
export function gunHeight(
  vehicle: Pick<VehicleDef, 'locomotion'>,
  hardpoint: Pick<HardpointDef, 'on' | 'height'>,
  weapon: Pick<WeaponDef, 'barrel' | 'launchFrom'>,
): number {
  const { kind } = vehicle.locomotion;
  if (weapon.launchFrom === 'turret') {
    return kind === 'legged' ? ROOF.walker : ROOF.tank;
  }
  if (kind === 'static') {
    return SENTRY_GUN_HEIGHT;
  }
  const { model } = weapon.barrel;
  const lift = model !== undefined && LIFTED.includes(model) ? POD_LIFT : 0;
  if (kind === 'legged') {
    return WALKER_GUN_HEIGHT + lift;
  }
  return (hardpoint.on === 'turret' ? TURRET_ORIGIN : HULL_ORIGIN) + hardpoint.height + lift;
}

/**
 * How far up (rad) a lobbing gun points to send its shot along its arc to
 * `distance` u away: the arc's own slope as it leaves the tube. 0 for guns
 * that fire straight.
 */
export function launchPitch(weapon: WeaponDef, distance: number | undefined): number {
  const { arc, radius } = weapon.projectile;
  if (arc === undefined || weapon.barrel.length === 0) {
    return 0;
  }
  const range = clamp(distance ?? arc.maxRange, arc.minRange, arc.maxRange);
  const rise = 4 * lobApex(arc, range) + radius - arc.launchHeight;
  return clamp(Math.atan2(rise, range), 0, MAX_PITCH);
}

/** How far up the gun on `mount` should point for where its vehicle is aiming. */
export function wantedPitch(vehicle: Vehicle, mount: WeaponMount): number {
  const { aimPoint } = vehicle.command;
  return launchPitch(mount.weapon.def, aimPoint?.distanceTo(vehicle.launchPoint(mount)));
}

/**
 * How far up (rad) a gun at `from` u above the floor tips to point at a spot
 * `to` u up and `distance` u ahead: a soldier's gun seen through his eyes (P1),
 * aimed where its shots will fly. Level when the spot is nearer than its own length.
 */
export function pitchToward(from: number, to: number, distance: number): number {
  return distance > NEAREST_TIP ? clamp(Math.atan2(to - from, distance), -MAX_PITCH, MAX_PITCH) : 0;
}
const NEAREST_TIP = 0.5;

/** One frame of a gun tipping from `pitch` toward `target`. */
export function stepPitch(pitch: number, target: number, seconds: number): number {
  return pitch + (target - pitch) * (1 - Math.exp(-PITCH_RATE * seconds));
}

/** The drawn muzzle of a gun `length` u long, tipped up by `pitch` about its hardpoint. */
export function tiltedMuzzle(height: number, length: number, pitch: number): MuzzlePose {
  return {
    height: height + length * Math.sin(pitch),
    setback: length * (1 - Math.cos(pitch)),
    pitch,
  };
}

/** A shot just out of its drawn muzzle, against the sim's path. */
export interface MuzzleExit {
  /** How far (u) above the sim's path it is drawn; negative is below. */
  readonly rise: number;
  /** How much of the muzzle's setback is left: 1 at the muzzle, 0 where the paths meet. */
  readonly left: number;
  /** How steeply (rise per u) its drawn path climbs against the sim's: which way it points. */
  readonly slope: number;
}

/**
 * A shot `traveled` u out of a muzzle drawn `gap` u off the sim's path, its
 * barrel pointing `slope` (rise per u) off that path: it leaves along the
 * barrel and joins the path `meets` u out, level with it (a cubic Hermite
 * curve). Rising from the first tick instead, a rocket's tail came up
 * through the top of the tube it was still in (Brendan, 2026-12-18).
 */
export function muzzleExit(
  gap: number,
  slope: number,
  traveled: number,
  meets: number,
): MuzzleExit {
  if (meets <= 0 || traveled >= meets) {
    return { rise: 0, left: 0, slope: 0 };
  }
  const t = clamp(traveled / meets, 0, 1);
  // Hermite's weights: of where it starts, and of the way it starts.
  const fromStart = 2 * t ** 3 - 3 * t ** 2 + 1;
  const fromBarrel = t ** 3 - 2 * t ** 2 + t;
  const rise = gap * fromStart + slope * meets * fromBarrel;
  const climb = (gap * (6 * t ** 2 - 6 * t)) / meets + slope * (3 * t ** 2 - 4 * t + 1);
  return { rise, left: fromStart, slope: climb };
}

/**
 * A straight shot `traveled` u out of a muzzle drawn `gap` u off its flying
 * height: a straight line from the muzzle down (or up) to that height
 * `reach` u out, where its shooter aimed, then level. Bending onto it within
 * a few u instead, a tall gun's tracers dipped in first person (2026-12-26).
 */
export function straightExit(gap: number, traveled: number, reach: number): MuzzleExit {
  if (reach <= 0 || traveled >= reach) {
    return { rise: 0, left: 0, slope: 0 };
  }
  const left = 1 - traveled / reach;
  return { rise: gap * left, left, slope: -gap / reach };
}
