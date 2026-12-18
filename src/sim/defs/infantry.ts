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

/** Three machine gun rounds, or one of anything bigger (Brendan, Infantry 13). */
const HEALTH = 6;

/** Carried, not mounted: vehicles and walls never catch on it. */
const CARRIED: BarrelDef = { length: 0.42, radius: 0.03, look: 'thin-tube', collides: false };

/**
 * Short bursts from a magazine of 20, then 2.5 s to change it. Each round is
 * too weak to need a warning sign: five of them would hide the squad.
 */
export const RIFLE: WeaponDef = {
  name: 'Rifle',
  size: 'small',
  recoil: 'low',
  barrel: CARRIED,
  muzzles: [{ right: 0 }],
  damage: 0.4,
  projectile: { speed: 70, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(7),
  breaksCover: false,
  limiters: [{ kind: 'magazine', rounds: 20, interval: 7 / 60, reloadSeconds: 2.5 }],
};

/**
 * The tank's own machine gun with smaller numbers: less damage, and it
 * overheats a little sooner (3 s of fire). Same rate, same heat bar, and it
 * warns you. About twice a rifleman's damage over time (Brendan, Infantry 13).
 */
export const SQUAD_GUN: WeaponDef = tuneWeapon(MACHINE_GUN, {
  damage: 0.6,
  addSpread: degToRad(5),
  heat: { capacity: 1.2 },
  warning: { seconds: 0.7, burstGap: 0.2 },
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
    { kind: 'reload', seconds: 6 },
    { kind: 'windup', seconds: 1 },
  ],
};

/** The flamethrower, carried: shorter, weaker, and it warns you. */
export const HAND_FLAMER: WeaponDef = {
  ...tuneWeapon(FLAMETHROWER, {
    damage: 0.14,
    heat: { capacity: 0.7, rearmAt: 0 },
    warning: { seconds: 0.4, burstGap: 0.3 },
    barrel: { ...CARRIED, radius: 0.05 },
  }),
  cone: { range: 4.6, angle: degToRad(22) },
  burn: { seconds: 1, perSecond: 3 },
  visualScale: 0.6,
};

const BODY = {
  pinSeconds: 2,
  nearMiss: { pinSeconds: 1.2, margin: 1 },
  dive: {
    speed: 5.5,
    deceleration: 10,
    warning: 0.4,
    chance: 0.65,
    fromFire: { notice: 1, seconds: 0.7 },
  },
};

/** A soldier with `weapon`. Any of them is dropped by a shell passing through, and tanks drive past them. */
function soldier(name: string, kit: SoldierKit, weapon: WeaponDef, height = 0.625): VehicleDef {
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
        height,
      },
    ],
    loadout: { hands: weapon },
    infantry: { kit, ...BODY },
  };
}

export const RIFLEMAN: VehicleDef = soldier('Rifleman', 'rifle', RIFLE);

export const ROCKET_SOLDIER: VehicleDef = soldier(
  'Rocket soldier',
  'rocket',
  SHOULDER_ROCKET,
  0.82,
);

const GUNNER = soldier('Machine gunner', 'machine-gun', SQUAD_GUN);
/** A heavy gun: he swings it round slower than a rifle, so you can still get past his side, but not stroll. */
export const MACHINE_GUNNER: VehicleDef = {
  ...GUNNER,
  turret: { ...GUNNER.turret, traverseRate: 1.8 },
};

const FLAMER = soldier('Flame soldier', 'flamer', HAND_FLAMER);
/** His fuel goes up with him: any soldier right beside him falls, a tank is only singed. */
export const FLAME_SOLDIER: VehicleDef = {
  ...FLAMER,
  infantry: {
    kit: 'flamer',
    ...BODY,
    fuel: { splash: { radius: 1.8, damage: 12 }, burn: { seconds: 1.5, perSecond: 4 } },
  },
};
