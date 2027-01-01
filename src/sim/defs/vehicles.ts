import { degToRad } from '../core/angles';
import type { HardpointDef, VehicleDef } from '../vehicles/VehicleDef';
import { HEAVY_ARMOR, SCOUT_ARMOR, TANK_ARMOR } from './armor';
import {
  ALLY_TANK_CANNON,
  HEAVY_TANK_CANNON,
  HEAVY_TANK_MG,
  LIGHT_TANK_CANNON,
  SCOUT_MG,
} from './enemyWeapons';
import { CHAIN_GUN, LIGHT_CANNON, MACHINE_GUN, MINE_LAYER, MISSILE_POD } from './weapons';

// Vehicle tuning (GDD §3, §5; M2 plan D3, D4). Starting values: edit and save,
// and Vite reloads the game with the new numbers.

/** Turret pivot, matching the primitive model (M2-6). */
const TURRET_PIVOT_FORWARD = -0.05;

/** The main gun's hardpoint: the mantlet front, centered. With the cannon's 1.05 barrel, the muzzle is 1.65 ahead. */
const MAIN_GUN: HardpointDef = {
  id: 'main',
  on: 'turret',
  at: { forward: 0.6, right: 0 },
  size: 'large',
  trigger: 'primary',
  height: 0.16,
};

/** The coaxial hardpoint, left of the main gun and lower (as in the prototype). Small: the secondary is a sidekick (P42, Brendan). */
const COAX: HardpointDef = {
  id: 'coax',
  on: 'turret',
  at: { forward: 0.43, right: -0.2 },
  size: 'small',
  trigger: 'secondary',
  height: 0.11,
};

/**
 * The utility hardpoint (walker spike, deployables): behind the hull, so a
 * mine layer drops its mines just clear of the tank.
 */
const REAR: HardpointDef = {
  id: 'rear',
  on: 'hull',
  at: { forward: -1.5, right: 0 },
  size: 'small',
  trigger: 'utility',
  height: 0,
};

/** The player's tank's tracks, which an allied one's are a slower version of. */
const MEDIUM_TRACKS = {
  kind: 'tracked',
  topSpeed: 7,
  reverseFactor: 0.6,
  accelTime: 0.4,
  stopTime: 0.25,
  shiftTime: 0.15,
  turnRate: 2.3,
  turnAccelTime: 0.1,
  grip: 40,
} as const;

export const PLAYER_TANK: VehicleDef = {
  name: 'Player tank',
  leavesWreck: true,
  look: 'medium',
  mass: 30,
  hull: { length: 2.4, width: 1.6 },
  health: 100,
  armor: TANK_ARMOR,
  locomotion: MEDIUM_TRACKS,
  turret: {
    traverseRate: 4.0,
    spinUpTime: 0.05,
    snapAngle: degToRad(1),
    minAimDistance: 1.2,
    pivotForward: TURRET_PIVOT_FORWARD,
  },
  maxRecoil: 'high',
  hardpoints: [MAIN_GUN, COAX, REAR],
  loadout: { main: LIGHT_CANNON, coax: MACHINE_GUN, rear: MINE_LAYER },
};

/**
 * A computer ally in a tank like yours (a boost): slower, a little thinner,
 * with weaker guns and no deployable.
 */
export const ALLY_TANK: VehicleDef = {
  ...PLAYER_TANK,
  name: 'Medium tank',
  health: 85,
  locomotion: { ...MEDIUM_TRACKS, topSpeed: 4.5, turnRate: 1.6 },
  turret: { ...PLAYER_TANK.turret, traverseRate: 2.2 },
  hardpoints: [MAIN_GUN, COAX],
  loadout: { main: ALLY_TANK_CANNON, coax: HEAVY_TANK_MG },
};

/**
 * The light tank (M7-2b), the insurgents' standard vehicle: smaller than the
 * player's medium, so the two no longer look alike.
 */
export const INSURGENT_TANK: VehicleDef = {
  name: 'Light tank',
  leavesWreck: true,
  look: 'light',
  mass: 20,
  hull: { length: 2, width: 1.35 },
  // Brendan 2026-12-13: 60 (50 felt too weak with the light cannon), rear ×1.5 (GDD §5).
  health: 60,
  armor: TANK_ARMOR,
  locomotion: {
    kind: 'tracked',
    topSpeed: 4,
    reverseFactor: 0.6,
    accelTime: 0.5,
    stopTime: 0.15,
    shiftTime: 0.2,
    turnRate: 1.4,
    turnAccelTime: 0.1,
    // High enough that a full-speed ram shoves it ~1 u sideways, not ~6 u (M2-3b).
    grip: 50,
  },
  turret: {
    traverseRate: 1.8,
    spinUpTime: 0.05,
    snapAngle: degToRad(1),
    minAimDistance: 1.2,
    // Set back, behind the long nose (M7-2b2).
    pivotForward: -0.35,
  },
  maxRecoil: 'medium',
  hardpoints: [{ ...MAIN_GUN, at: { forward: 0.36, right: 0 }, size: 'medium' }],
  loadout: { main: LIGHT_TANK_CANNON },
};

/**
 * The heavy tank (M7-2b): slow to drive, slow to turn its hull and its turret,
 * so the answer is to get round it. Under 2 u wide because enemy routes keep
 * 1 u from cover (`NAV_GRID.clearance`).
 */
export const HEAVY_TANK: VehicleDef = {
  name: 'Heavy tank',
  leavesWreck: true,
  look: 'heavy',
  mass: 60,
  hull: { length: 2.9, width: 1.8 },
  health: 120,
  armor: HEAVY_ARMOR,
  locomotion: {
    kind: 'tracked',
    topSpeed: 2.5,
    reverseFactor: 0.6,
    accelTime: 0.8,
    stopTime: 0.25,
    shiftTime: 0.3,
    turnRate: 0.8,
    turnAccelTime: 0.2,
    grip: 50,
  },
  turret: {
    // A half turn in 2.4 s (Brendan: it took too long to get its gun on you; was 1).
    traverseRate: 1.3,
    spinUpTime: 0.1,
    snapAngle: degToRad(1),
    minAimDistance: 1.4,
    pivotForward: -0.1,
  },
  maxRecoil: 'high',
  hardpoints: [
    { ...MAIN_GUN, at: { forward: 0.76, right: 0 } },
    // On the roof, by the commander's hatch (M7-2b2, Brendan); long enough to fire past the turret's front.
    { ...COAX, at: { forward: 0.3, right: 0.3 }, height: 0.46 },
  ],
  loadout: { main: HEAVY_TANK_CANNON, coax: HEAVY_TANK_MG },
};

/**
 * The scout (M7-2b3): a Humvee with a machine gun on the roof. Fast, fragile,
 * and on wheels: it can't turn on the spot, so it keeps moving.
 */
export const SCOUT: VehicleDef = {
  name: 'Scout',
  leavesWreck: true,
  look: 'scout',
  mass: 8,
  hull: { length: 2.15, width: 1.3 },
  health: 30,
  armor: SCOUT_ARMOR,
  locomotion: {
    kind: 'wheeled',
    topSpeed: 6.5,
    reverseFactor: 0.5,
    accelTime: 0.7,
    stopTime: 0.4,
    shiftTime: 0.15,
    turnRate: 2.6,
    turnAccelTime: 0.15,
    turnRadius: 1.8,
    grip: 50,
  },
  turret: {
    traverseRate: 3,
    spinUpTime: 0.05,
    snapAngle: degToRad(1),
    minAimDistance: 1,
    pivotForward: -0.15,
  },
  maxRecoil: 'low',
  hardpoints: [
    {
      id: 'roof',
      on: 'turret',
      at: { forward: 0.25, right: 0 },
      size: 'small',
      trigger: 'primary',
      height: 0.24,
    },
  ],
  loadout: { roof: SCOUT_MG },
};

/** The nearest point (u) a walker's arms turn in to meet at; aiming closer doesn't cross them further (P50). */
const ARMS_MEET_FROM = 5;

/** Walker spike: chain gun on the right arm (primary; the heavy MG until it became a small gun), fixed to the torso, which turns with the aim. */
const RIGHT_ARM: HardpointDef = {
  id: 'right-arm',
  on: 'turret',
  at: { forward: 0.35, right: 0.85 },
  size: 'medium',
  trigger: 'primary',
  convergeFrom: ARMS_MEET_FROM,
  height: 0,
};

/** Walker spike: missile pod on the left arm (secondary). */
const LEFT_ARM: HardpointDef = {
  id: 'left-arm',
  on: 'turret',
  at: { forward: 0.35, right: -0.85 },
  size: 'medium',
  trigger: 'secondary',
  convergeFrom: ARMS_MEET_FROM,
  height: 0.1,
};

/**
 * Walker spike (branch `spike/walker`, not in the slice): a heavy two-legged
 * mech, twin-stick. The legs walk any way the left stick says and the hips
 * follow; the torso (the "turret") carries both arms and turns with the aim.
 * Round hull so it strafes and turns without catching corners. Placeholder tuning.
 */
export const WALKER: VehicleDef = {
  name: 'Walker',
  mass: 40,
  hull: { length: 2, width: 2, shape: 'circle' },
  health: 140,
  armor: TANK_ARMOR,
  locomotion: {
    kind: 'legged',
    topSpeed: 4.5,
    accelTime: 0.5,
    stopTime: 0.35,
    turnRate: 2.5,
    turnAccelTime: 0.15,
  },
  turret: {
    traverseRate: 3,
    spinUpTime: 0.05,
    snapAngle: degToRad(1),
    minAimDistance: 1.5,
    pivotForward: 0,
  },
  maxRecoil: 'medium',
  // Utility behind the hips, like the tank's (P71, Brendan).
  hardpoints: [RIGHT_ARM, LEFT_ARM, { ...REAR, at: { forward: -1.3, right: 0 } }],
  loadout: { 'right-arm': CHAIN_GUN, 'left-arm': MISSILE_POD, rear: MINE_LAYER },
};
