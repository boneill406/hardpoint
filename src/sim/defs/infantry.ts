import type { ArmorDef } from '../combat/ArmorDef';
import type { WeaponDef } from '../combat/WeaponDef';
import { degToRad } from '../core/angles';
import type { InfantryDef, SoldierSpot } from '../vehicles/InfantryDef';
import type { VehicleDef } from '../vehicles/VehicleDef';

// Squads on foot (docs/plans/infantry.md). One vehicle def each, drawn as
// several soldiers. Starting numbers: edit and save to try them in play.

/** Soldiers have no front or rear. */
const NO_ARMOR: ArmorDef = {
  front: 1,
  side: 1,
  rear: 1,
  barrel: 1,
  frontArc: degToRad(45),
  rearArc: degToRad(45),
  faceRule: 'struck',
};

/** A loose arrowhead, its leader in the middle: the last one standing. */
const FIVE: readonly SoldierSpot[] = [
  { forward: 0.1, right: 0 },
  { forward: 0.2, right: -0.42 },
  { forward: 0.2, right: 0.42 },
  { forward: -0.4, right: -0.6 },
  { forward: -0.4, right: 0.6 },
];

const ON_FOOT: Omit<InfantryDef, 'soldiers'> = {
  soldierRadius: 0.25,
  pinSeconds: 2,
  dive: { speed: 5.5, deceleration: 9 },
};

/** Health per soldier: three machine gun rounds, or one of anything bigger. */
const SOLDIER_HEALTH = 6;

/**
 * The squad's rifles as one weapon: the muzzles are the soldiers, who fire in
 * turn, about one shot a second each. Chip damage; ignored, it adds up.
 */
export const SQUAD_RIFLES: WeaponDef = {
  name: 'Rifles',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0.35, radius: 0.03, look: 'thin-tube', collides: false },
  muzzles: FIVE,
  damage: 0.6,
  projectile: { speed: 70, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(5),
  breaksCover: false,
  limiters: [
    { kind: 'reload', seconds: 12 / 60 },
    // One warning as they take aim, not one per shot.
    { kind: 'windup', seconds: 0.5, burstGap: 0.3 },
  ],
};

/** Five riflemen: quick to mow down, a waste of cannon shells, no threat alone. */
export const RIFLE_SQUAD: VehicleDef = {
  name: 'Rifle squad',
  mass: 1,
  // The circle five standing soldiers fill (`Infantry.footprint`; a test keeps them in step).
  hull: { length: 1.94, width: 1.94, shape: 'circle' },
  health: FIVE.length * SOLDIER_HEALTH,
  armor: NO_ARMOR,
  locomotion: {
    kind: 'legged',
    topSpeed: 2.5,
    accelTime: 0.3,
    stopTime: 0.2,
    turnRate: 6,
    turnAccelTime: 0.1,
  },
  turret: {
    traverseRate: 4,
    spinUpTime: 0.1,
    snapAngle: degToRad(1),
    minAimDistance: 0.5,
    pivotForward: 0,
  },
  maxRecoil: 'low',
  hardpoints: [
    {
      id: 'rifles',
      on: 'turret',
      at: { forward: 0, right: 0 },
      size: 'small',
      trigger: 'primary',
      height: 0.55,
    },
  ],
  loadout: { rifles: SQUAD_RIFLES },
  infantry: { ...ON_FOOT, soldiers: FIVE },
};
