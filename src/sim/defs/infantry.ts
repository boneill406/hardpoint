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

/** Where a soldier holds one kind of gun, standing, measured from his middle (u). */
export interface Hold {
  /** To his right: guns are held at the shoulder, not down his middle. */
  readonly right: number;
  /** Ahead of him, to the very tip of the muzzle. */
  readonly reach: number;
  /** Above the floor, at the muzzle. */
  readonly height: number;
}

/**
 * How each gun is held (P1): the figure draws it here
 * (`render/views/infantry/soldierBody`) and his shots leave from its muzzle,
 * turned in to meet at what he aims at, so the two always agree.
 */
export const HOLDS: Readonly<Record<SoldierKit, Hold>> = {
  // Rifles, machine guns and the sergeant's guns where the model's hands hold the weapon pack's
  // guns at their true size (soldier models M4): the machine guns' muzzles nearer than before
  // (0.61), the sergeant's pistol out in both hands as far as a man's arms reach (M3c: a
  // centimeter nearer than M4's, which his arms, bent at run time, couldn't quite reach).
  rifle: { right: 0.06, reach: 0.48, height: 0.61 },
  sergeant: { right: 0.06, reach: 0.33, height: 0.6 },
  'machine-gun': { right: 0.06, reach: 0.53, height: 0.62 },
  // On his shoulder.
  rocket: { right: 0.12, reach: 0.49, height: 0.825 },
  flamer: { right: 0.06, reach: 0.48, height: 0.625 },
};

/** Nearer than this (u) his shots no longer turn in to meet: a gun held at the shoulder can't swing across his chest. */
export const SOLDIER_CONVERGE_FROM = 0.8;

/** Carried, not mounted: vehicles and walls never catch on it. */
const CARRIED: BarrelDef = { length: 0.42, radius: 0.03, look: 'thin-tube', collides: false };

/** `kit`'s barrel, `radius` thick, and its muzzle, where he holds it. */
export function carried(
  kit: SoldierKit,
  radius = CARRIED.radius,
): Pick<WeaponDef, 'barrel' | 'muzzles'> {
  const { reach, right } = HOLDS[kit];
  return { barrel: { ...CARRIED, length: reach, radius }, muzzles: [{ right }] };
}

/**
 * Short bursts from a magazine of 20, then 2.5 s to change it. Each round is
 * too weak to need a warning sign: five of them would hide the squad.
 */
export const RIFLE: WeaponDef = {
  name: 'Rifle',
  size: 'small',
  recoil: 'low',
  ...carried('rifle'),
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
export const SQUAD_GUN: WeaponDef = {
  ...tuneWeapon(MACHINE_GUN, {
    damage: 0.6,
    addSpread: degToRad(5),
    heat: { capacity: 1.2 },
    warning: { seconds: 0.7, burstGap: 0.2 },
    barrel: carried('machine-gun').barrel,
  }),
  muzzles: carried('machine-gun').muzzles,
};

/**
 * The sergeant's submachine gun (P3, Brendan): short and fast. A round does
 * less than a rifle's but there are twice as many, and they spread wide, so
 * past about 8 u most miss a tank. Starting numbers.
 */
export const SUBMACHINE_GUN: WeaponDef = {
  name: 'Submachine gun',
  size: 'small',
  recoil: 'low',
  ...carried('sergeant'),
  damage: 0.35,
  projectile: { speed: 60, radius: 0.04, lifetime: 0.3, look: 'tracer' },
  spread: degToRad(11),
  breaksCover: false,
  limiters: [{ kind: 'magazine', rounds: 30, interval: 1 / 14, reloadSeconds: 2.5 }],
};

/**
 * The sergeant's hand grenade (P3): lobbed like the grenade launcher's, over
 * cover, but thrown short and slow, after 1 s of warning. It flies to where
 * you were when he let go, so a tank that moves off is missed. It rolls a
 * little and goes off 1.6 s after leaving his hand, or at once on touching a
 * tank. Splash only. Starting numbers.
 */
export const HAND_GRENADE: WeaponDef = {
  name: 'Hand grenade',
  size: 'small',
  recoil: 'low',
  // Nothing to see: it leaves his hand, over his head.
  barrel: { length: 0.1, radius: 0.03, look: 'thin-tube', collides: false },
  muzzles: [{ right: 0 }],
  damage: 10,
  projectile: {
    // Unused: a lobbed shot's speed comes from its range and flight time.
    speed: 10,
    radius: 0.07,
    // A safety net only: the fuse always decides first.
    lifetime: 5,
    look: 'grenade',
    arc: { launchHeight: 1, minRange: 4, maxRange: 9, flightTime: 0.9, apex: 1.8 },
  },
  grenade: {
    tapWindow: 0.25,
    tapFuse: 1.6,
    maxFuse: 3,
    rollFraction: 0.25,
    rollFriction: 6,
    bounce: 0.4,
  },
  splash: { radius: 1.6, damage: 10 },
  spread: 0,
  breaksCover: false,
  visualScale: 0.7,
  limiters: [
    { kind: 'reload', seconds: 8 },
    { kind: 'windup', seconds: 1 },
  ],
};

/** One rocket, slow enough to step out of the way of, after 1 s of warning. */
export const SHOULDER_ROCKET: WeaponDef = {
  ...LIGHT_MISSILE_POD,
  name: 'Shoulder rocket',
  ...carried('rocket', 0.06),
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
    // 4.2 a second, as before the tank's went from 30 to 45.
    damage: 4.2 / 45,
    heat: { capacity: 0.7, rearmAt: 0 },
    warning: { seconds: 0.4, burstGap: 0.3 },
    barrel: carried('flamer', 0.05).barrel,
  }),
  muzzles: carried('flamer').muzzles,
  cone: { range: 4.6, angle: degToRad(22) },
  burn: { seconds: 1, perSecond: 3 },
  visualScale: 0.6,
};

const BODY = {
  pinSeconds: 2,
  // A brisk walk is fine; running (the drawn run starts about here), his shots go wide. Starting numbers.
  movingSpread: { above: 1.2, times: 2.5 },
  nearMiss: { pinSeconds: 1.2, margin: 1 },
  dive: {
    speed: 5.5,
    deceleration: 10,
    warning: 0.4,
    chance: 0.65,
    fromFire: { notice: 1, seconds: 0.7 },
  },
};

/** Where a soldier carries grenades: thrown with the utility trigger (E or G for you). */
export const POCKET = 'pocket';

/**
 * A soldier with `weapon`, and grenades if he has `thrown`. Any of them is
 * dropped by a shell passing through, and tanks drive past them.
 */
function soldier(name: string, kit: SoldierKit, weapon: WeaponDef, thrown?: WeaponDef): VehicleDef {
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
        convergeFrom: SOLDIER_CONVERGE_FROM,
        // Cosmetic, like every hardpoint height; drawn by the gun he carries now (`HOLDS`).
        height: HOLDS[kit].height,
      },
      {
        id: POCKET,
        on: 'turret',
        at: { forward: 0, right: 0.05 },
        size: 'small',
        trigger: 'utility',
        // Cosmetic: no grenade is drawn in his hand.
        height: 0.9,
      },
    ],
    loadout: thrown === undefined ? { hands: weapon } : { hands: weapon, [POCKET]: thrown },
    infantry: { kit, ...BODY },
  };
}

export const RIFLEMAN: VehicleDef = soldier('Rifleman', 'rifle', RIFLE);

/**
 * One to each squad (P3, Brendan): a little tougher, a submachine gun, and
 * grenades for a tank that sits still or hides behind cover.
 */
export const SERGEANT: VehicleDef = {
  ...soldier('Sergeant', 'sergeant', SUBMACHINE_GUN, HAND_GRENADE),
  health: 9,
};

export const ROCKET_SOLDIER: VehicleDef = soldier('Rocket soldier', 'rocket', SHOULDER_ROCKET);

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
