import type { InfantryDef } from './InfantryDef';
import type { ReactorDef } from './Reactor';
import type { ArmorDef } from '../combat/ArmorDef';
import type { WeaponDef } from '../combat/WeaponDef';
import type { DrivetrainDef } from './locomotion/Drivetrain';

/**
 * Design cap on any vehicle's top speed (u/s), including future chassis and
 * upgrades (`resolveBuild` must clamp to it). Physics sizes its contact
 * prediction from it, so nothing can move fast enough to sink into an
 * obstacle or another tank between ticks (T-66). Raise it deliberately.
 */
export const MAX_VEHICLE_SPEED = 12;

/**
 * A vehicle variant as plain data (CLAUDE.md rule 8). The player tank and the
 * insurgent tank are two of these, not two classes; `createVehicle` turns one
 * into a `Vehicle`. Values live in `src/sim/defs/vehicles.ts`.
 */
export interface VehicleDef {
  readonly name: string;
  /** Which tank shape is drawn (M7-2b2); `medium` when left out. Cosmetic: the sim never reads it. */
  readonly look?: TankLook;
  /** Its paint and decal, for a vehicle whose player chose them (garage plan step 7). Cosmetic, like `look`. */
  readonly livery?: Livery;
  /** Relative units. Heavier vehicles shove harder and are harder to shove (M2-3). */
  readonly mass: number;
  readonly hull: HullDef;
  /** Hit points when undamaged (the GDD's "armor" bar). */
  readonly health: number;
  /** Hits never bring it below 1 health, so it is never destroyed (playtesting: `?invincible=on`, your vehicle). */
  readonly invincible?: boolean;
  /** Damage multipliers by face (GDD §5). */
  readonly armor: ArmorDef;
  readonly locomotion: LocomotionDef;
  readonly turret: TurretDef;
  /** Where weapons can attach, in the order they are updated and fire (M3 plan D14). */
  readonly hardpoints: readonly HardpointDef[];
  /** The hardest-kicking gun it can carry on any hardpoint (P42). */
  readonly maxRecoil: RecoilLevel;
  /** Which weapon is fitted to which hardpoint (by id). Hardpoints may be left empty. */
  readonly loadout: Readonly<Record<string, WeaponDef>>;
  /** Energy pool for energy weapons (walker spike); `DEFAULT_REACTOR` when left out. */
  readonly reactor?: ReactorDef;
  /**
   * Seconds before it shuts down and is removed (walker spike: a deployed
   * sentry). Left out, it lasts until destroyed.
   */
  readonly lifetime?: number;
  /** Set for a soldier on foot: vehicles drive through him, shells pass through him. */
  readonly infantry?: InfantryDef;
  /** Destroyed, it leaves a wreck on its footprint (wrecks plan W1): tanks and the Humvee. */
  readonly leavesWreck?: boolean;
}

/** What a vehicle wears, ids in `defs/liveries`. One left out, or unknown, is the plain one. */
export interface Livery {
  readonly paint?: string;
  readonly decal?: string;
}

/** The player's medium tank, the insurgents' light and heavy ones, or their Humvee scout. */
export type TankLook = 'medium' | 'light' | 'heavy' | 'scout';

/**
 * Which trigger fires a weapon: primary (cannon) or secondary (machine gun),
 * GDD §3; utility (deployables: mines; walker spike, weapons design §4).
 */
export type WeaponSlot = 'primary' | 'secondary' | 'utility';

/** A weapon fits hardpoints of its size or bigger (`fitsHardpoint`, P36; validated when a vehicle is built). */
export type HardpointSize = 'small' | 'medium' | 'large';

/**
 * How hard a gun kicks, and how much a vehicle can take (P42, Brendan: a light
 * cannon is for tanks, a walker would fall over firing a heavy one). Low:
 * machine guns, rockets, grenades, flamers, beams, deployables.
 */
export type RecoilLevel = 'low' | 'medium' | 'high';

/**
 * A place on the chassis where a weapon can be fitted (D14). The weapon
 * brings its own barrel; its muzzle is this position plus the barrel's
 * length, so swapping weapons never means re-entering muzzle numbers.
 */
export interface HardpointDef {
  readonly id: string;
  /** Turret hardpoints turn with the aim; hull hardpoints face along the hull. */
  readonly on: 'turret' | 'hull';
  /** Where the barrel starts (u), relative to the turret pivot or the hull center. */
  readonly at: {
    /** Along the turret's (or hull's) facing. */
    readonly forward: number;
    /** To its right; negative is left. */
    readonly right: number;
  };
  readonly size: HardpointSize;
  readonly trigger: WeaponSlot;
  /**
   * For guns carried wide apart (a walker's arms, P48): the gun turns in so
   * its shots meet the others' at the aim point, but never nearer than this
   * many u from the turret's pivot. Aim closer and they still meet there (P50,
   * Brendan). Turret hardpoints only; without it, guns fire parallel.
   */
  readonly convergeFrom?: number;
  /** Barrel height above the frame's origin (turret pivot or hull center), u. Cosmetic: the sim is planar. */
  readonly height: number;
}

/** How the turret follows the aim point (GDD §3, M3 plan D1). */
export interface TurretDef {
  /** rad/s, in world terms: the turret is stabilized, so hull turning doesn't add to it. */
  readonly traverseRate: number;
  /** Seconds the turret waits before it starts to traverse toward a new aim (whole ticks). */
  readonly spinUpTime: number;
  /** Within this angle (rad) of the aim, the turret snaps onto it and stops. */
  readonly snapAngle: number;
  /** Aim points closer than this to the tank (u) are ignored, so it doesn't spin under the cursor. */
  readonly minAimDistance: number;
  /** Where the turret pivots, along the hull from its center (u, negative = behind). */
  readonly pivotForward: number;
}

/** The hull footprint, which is also its collision box (GDD §3). */
export interface HullDef {
  /** Units, along the heading. */
  readonly length: number;
  /** Units, across the heading. */
  readonly width: number;
  /**
   * Collision shape (walker spike): `box` (default, `length` × `width`) or
   * `circle` (diameter `width`), for a walker that strafes and turns on the
   * spot without snagging corners.
   */
  readonly shape?: 'box' | 'circle';
}

/** One entry per `Locomotion` implementation; `kind` picks the class. Hover comes later. */
export type LocomotionDef =
  TrackedLocomotionDef | WheeledLocomotionDef | LeggedLocomotionDef | StaticLocomotionDef;

/** Wheels (M7-2b3, the scout): turns only while rolling. */
export interface WheeledLocomotionDef extends DrivetrainDef {
  readonly kind: 'wheeled';
  /** Fastest the hull turns at any speed, rad/s. */
  readonly turnRate: number;
  readonly turnAccelTime: number;
  /** Tightest circle it can drive (u); at low speed this, not `turnRate`, is the limit. */
  readonly turnRadius: number;
  /** As on tracks: most sideways velocity the tires can cancel per second, u/s². */
  readonly grip: number;
}

/**
 * Doesn't move at all (walker spike: a deployed sentry). Its body is anchored
 * too, so tanks and shots can't shove it: they stop against it like a pillar.
 */
export interface StaticLocomotionDef {
  readonly kind: 'static';
}

/**
 * Twin-stick walking (walker spike): walk in any direction at up to `topSpeed`,
 * with heavy inertia; the hips turn to face the way it walks.
 */
export interface LeggedLocomotionDef {
  readonly kind: 'legged';
  /** u/s in any direction. */
  readonly topSpeed: number;
  /** Seconds from rest to top speed. */
  readonly accelTime: number;
  /** Seconds from top speed to rest when the stick is let go. */
  readonly stopTime: number;
  /** Fastest the hips turn toward the walking direction, rad/s (kept low so the legs' steps can keep up). */
  readonly turnRate: number;
  /** Seconds to reach full turn rate. */
  readonly turnAccelTime: number;
}

export interface TrackedLocomotionDef extends DrivetrainDef {
  readonly kind: 'tracked';
  /** Hull turn rate at full turn input, rad/s. */
  readonly turnRate: number;
  /** Seconds from no turn to full turn rate. */
  readonly turnAccelTime: number;
  /** Most sideways velocity the tracks can cancel per second, u/s². Must exceed topSpeed × turnRate to hold a full-speed turn. */
  readonly grip: number;
}
