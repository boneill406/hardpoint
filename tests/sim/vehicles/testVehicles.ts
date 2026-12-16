import type { Transform } from '../../../src/sim/core/Transform';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TANK_ARMOR } from '../../../src/sim/defs/armor';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { MACHINE_GUN } from '../../../src/sim/defs/weapons';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import type { TrackedLocomotionDef, VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

/** Round numbers so expected values are easy to work out by hand. Not the game's tuning. */
export const TEST_LOCOMOTION: TrackedLocomotionDef = {
  kind: 'tracked',
  topSpeed: 10,
  reverseFactor: 0.5,
  accelTime: 0.5,
  stopTime: 0.25,
  shiftTime: 0.2,
  turnRate: 2,
  turnAccelTime: 0.1,
  grip: 40,
};

export const TEST_TANK: VehicleDef = {
  name: 'Test tank',
  mass: 10,
  hull: { length: 2, width: 1 },
  health: 100,
  armor: TANK_ARMOR,
  locomotion: TEST_LOCOMOTION,
  turret: {
    traverseRate: 3,
    spinUpTime: 0.05,
    snapAngle: 0.02,
    minAimDistance: 1,
    pivotForward: 0,
  },
  maxRecoil: 'high',
  hardpoints: [],
  loadout: {},
};

/**
 * A fixed cannon for combat mechanics tests (the slice cannon's old numbers:
 * 50 damage, 1.5 s reload, 90 u/s, 1.05 barrel). Not the game's tuning, so
 * retuning the player's gun doesn't break tests about how hits work.
 */
export const TEST_CANNON: WeaponDef = {
  name: 'Cannon',
  size: 'large',
  recoil: 'medium',
  barrel: { length: 1.05, radius: 0.1, look: 'tube-brake', collides: true },
  muzzles: [{ right: 0 }],
  damage: 50,
  projectile: { speed: 90, radius: 0.07, lifetime: 2, look: 'shell' },
  spread: 0,
  breaksCover: true,
  limiters: [{ kind: 'reload', seconds: 1.5 }],
};

/** The player's tank (hull, armor, hardpoints) carrying `TEST_CANNON` and the coax MG. */
export const CANNON_TANK: VehicleDef = {
  ...PLAYER_TANK,
  loadout: { main: TEST_CANNON, coax: MACHINE_GUN },
};

export const AT_ORIGIN: Transform = { position: Vec2.ZERO, heading: 0 };

/** A command with only throttle and turn set. */
export function drive(throttle: number, turn = 0): VehicleCommand {
  return { ...IDLE_COMMAND, throttle, turn };
}

/** A test tank that always follows `command`. */
export function scriptedTank(command: VehicleCommand, transform = AT_ORIGIN): Vehicle {
  return createVehicle(TEST_TANK, {
    transform,
    faction: 'player',
    controller: new ScriptedController(() => command),
  });
}

/** The same tank with no weapons fitted: hull-only collision, for tests about the hull. */
export function bareHull(def: VehicleDef): VehicleDef {
  return { ...def, loadout: {} };
}

/** The same tank with its barrels made non-solid: for tests of the muzzle-clearance safety net. */
export function nonCollidingBarrels(def: VehicleDef): VehicleDef {
  const loadout = Object.fromEntries(
    Object.entries(def.loadout).map(([id, weapon]) => [
      id,
      { ...weapon, barrel: { ...weapon.barrel, collides: false } },
    ]),
  );
  return { ...def, loadout };
}

/**
 * An insurgent with the hull and gun the physics tests were written for, so
 * retuning the real one (M7-2b made it smaller) doesn't change what they check.
 */
export const FULL_SIZE_INSURGENT: VehicleDef = {
  ...INSURGENT_TANK,
  hull: { length: 2.4, width: 1.6 },
  hardpoints: PLAYER_TANK.hardpoints.filter((hardpoint) => hardpoint.id === 'main'),
  turret: { ...INSURGENT_TANK.turret, pivotForward: PLAYER_TANK.turret.pivotForward },
  loadout: { main: TEST_CANNON },
};
