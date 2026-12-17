import type { ArmorDef } from '../combat/ArmorDef';
import { tuneWeapon } from '../combat/tuneWeapon';
import type { BarrelDef, WeaponDef } from '../combat/WeaponDef';
import { degToRad } from '../core/angles';
import type { SoldierKit } from '../vehicles/InfantryDef';
import type { VehicleDef } from '../vehicles/VehicleDef';
import { FLAMETHROWER, LIGHT_MISSILE_POD, MACHINE_GUN } from './weapons';

// Soldiers on foot (docs/plans/infantry.md). Who is in which squad: `enemies.ts`.
// Starting numbers: edit and save to try them in play.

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

/** Two machine gun rounds, or one of anything bigger. */
const HEALTH = 4;

/** Carried, not mounted: vehicles and walls never catch on it. */
const CARRIED: BarrelDef = { length: 0.42, radius: 0.03, look: 'thin-tube', collides: false };

/** About one shot a second. Too weak to need a warning sign: five of them would hide the squad. */
export const RIFLE: WeaponDef = {
  name: 'Rifle',
  size: 'small',
  recoil: 'low',
  barrel: CARRIED,
  muzzles: [{ right: 0 }],
  damage: 0.8,
  projectile: { speed: 70, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(5),
  breaksCover: false,
  limiters: [{ kind: 'reload', seconds: 0.9 }],
};

/** The machine gun, carried: 2.5 s bursts after 1 s to set up, 2 s to cool. */
export const SQUAD_GUN: WeaponDef = tuneWeapon(MACHINE_GUN, {
  damage: 0.35,
  shotSpeed: 0.9,
  addSpread: degToRad(3),
  heat: { cooling: 2, rearmAt: 0 },
  warning: { seconds: 1, burstGap: 0.2 },
  barrel: CARRIED,
});

/** One rocket, slow enough to step out of the way of, after 1 s of warning. */
export const SHOULDER_ROCKET: WeaponDef = {
  ...LIGHT_MISSILE_POD,
  name: 'Shoulder rocket',
  barrel: { ...CARRIED, radius: 0.06 },
  muzzles: [{ right: 0 }],
  damage: 14,
  splash: { radius: 1.2, damage: 6 },
  spread: degToRad(1.5),
  limiters: [
    { kind: 'reload', seconds: 5 },
    { kind: 'windup', seconds: 1 },
  ],
};

/** The flamethrower, carried: shorter, weaker, and it warns you. */
export const HAND_FLAMER: WeaponDef = {
  ...tuneWeapon(FLAMETHROWER, {
    damage: 0.2,
    heat: { capacity: 0.7, rearmAt: 0 },
    warning: { seconds: 0.4, burstGap: 0.3 },
    barrel: { ...CARRIED, radius: 0.05 },
  }),
  cone: { range: 4.6, angle: degToRad(22) },
  burn: { seconds: 1, perSecond: 4 },
  visualScale: 0.6,
};

/** A soldier with `weapon`. Any of them is dropped by a shell passing through, and tanks drive past them. */
function soldier(name: string, kit: SoldierKit, weapon: WeaponDef): VehicleDef {
  return {
    name,
    mass: 1,
    hull: { length: 0.5, width: 0.5, shape: 'circle' },
    health: HEALTH,
    armor: NO_ARMOR,
    locomotion: {
      kind: 'legged',
      topSpeed: 2.8,
      accelTime: 0.25,
      stopTime: 0.15,
      turnRate: 8,
      turnAccelTime: 0.1,
    },
    turret: {
      traverseRate: 5,
      spinUpTime: 0.1,
      snapAngle: degToRad(1),
      minAimDistance: 0.4,
      pivotForward: 0,
    },
    maxRecoil: 'low',
    hardpoints: [
      {
        id: 'hands',
        on: 'turret',
        at: { forward: 0, right: 0 },
        size: 'medium',
        trigger: 'primary',
        height: 0.55,
      },
    ],
    loadout: { hands: weapon },
    infantry: {
      kit,
      pinSeconds: 2,
      nearMiss: { pinSeconds: 1.2, margin: 1 },
      dive: { speed: 5, deceleration: 10 },
    },
  };
}

export const RIFLEMAN: VehicleDef = soldier('Rifleman', 'rifle', RIFLE);

export const ROCKET_SOLDIER: VehicleDef = soldier('Rocket soldier', 'rocket', SHOULDER_ROCKET);

const GUNNER = soldier('Machine gunner', 'machine-gun', SQUAD_GUN);
/** Heavy gun: he swings it round slowly, which is what lets you get past his side. */
export const MACHINE_GUNNER: VehicleDef = {
  ...GUNNER,
  turret: { ...GUNNER.turret, traverseRate: 0.7 },
};

export const FLAME_SOLDIER: VehicleDef = soldier('Flame soldier', 'flamer', HAND_FLAMER);
