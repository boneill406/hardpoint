import { tuneWeapon } from '../combat/tuneWeapon';
import type { WeaponDef } from '../combat/WeaponDef';
import { degToRad } from '../core/angles';
import type { SoldierKit } from '../vehicles/InfantryDef';
import type { VehicleDef } from '../vehicles/VehicleDef';
import {
  HAND_FLAMER,
  HAND_GRENADE,
  POCKET,
  RIFLE,
  RIFLEMAN,
  SHOULDER_ROCKET,
  SQUAD_GUN,
  SUBMACHINE_GUN,
} from './infantry';
import { FLAMETHROWER, MACHINE_GUN } from './weapons';

// You as a soldier on foot (sandbox, `?chassis=soldier`). Starting numbers.

/**
 * The squads' guns in your hands. Theirs are weak because they come five at a
 * time and warn you first; yours hit properly, hold steadier and don't wait.
 */
export const SOLDIER_WEAPONS: Readonly<Record<SoldierKit, WeaponDef>> = {
  rifle: {
    ...RIFLE,
    damage: 2,
    spread: degToRad(2),
    limiters: [{ kind: 'magazine', rounds: 30, interval: 7 / 60, reloadSeconds: 1.8 }],
  },
  // The tank's own, carried: kicks more, overheats sooner.
  'machine-gun': {
    ...tuneWeapon(MACHINE_GUN, {
      addSpread: degToRad(2.5),
      heat: { capacity: 0.8 },
      barrel: SQUAD_GUN.barrel,
    }),
    muzzles: SQUAD_GUN.muzzles,
  },
  rocket: {
    ...SHOULDER_ROCKET,
    damage: 24,
    splash: { radius: 1.5, damage: 12 },
    limiters: [{ kind: 'reload', seconds: 3 }],
  },
  flamer: {
    ...tuneWeapon(FLAMETHROWER, { damage: 21 / 45, barrel: HAND_FLAMER.barrel }),
    muzzles: HAND_FLAMER.muzzles,
    cone: { range: 5, angle: degToRad(24) },
    visualScale: 0.6,
  },
  // Key 5: the sergeant's (P3), steadier in your hands.
  sergeant: {
    ...SUBMACHINE_GUN,
    damage: 1.2,
    spread: degToRad(5),
  },
};

/**
 * Your grenades (P3, G or E): no warning to wait out. Tap to throw, with a
 * 1.6 s fuse; hold to cook it, and it goes off when you let go. One every 4 s.
 */
export const PLAYER_GRENADE: WeaponDef = {
  ...HAND_GRENADE,
  damage: 24,
  splash: { radius: 1.8, damage: 24 },
  limiters: [{ kind: 'semi' }, { kind: 'reload', seconds: 4 }],
};

/** The order of the number keys that pick them. */
export const SOLDIER_KITS = Object.keys(SOLDIER_WEAPONS) as readonly SoldierKit[];

/** Which kit `weapon` belongs to; undefined for anything not carried by you. */
export function kitOf(weapon: WeaponDef | undefined): SoldierKit | undefined {
  return SOLDIER_KITS.find((kit) => SOLDIER_WEAPONS[kit] === weapon);
}

const { infantry, locomotion } = RIFLEMAN;

/**
 * Tougher and quicker than theirs: two or three cannon hits. He never jumps or
 * throws himself down on his own, as that would take the controls from you;
 * getting out of the way is up to you. A tank that catches him still kills him.
 */
export const PLAYER_SOLDIER: VehicleDef = {
  ...RIFLEMAN,
  name: 'Soldier',
  health: 30,
  locomotion: locomotion.kind === 'legged' ? { ...locomotion, topSpeed: 3.8 } : locomotion,
  loadout: { hands: SOLDIER_WEAPONS.rifle, [POCKET]: PLAYER_GRENADE },
  ...(infantry === undefined
    ? {}
    : {
        infantry: {
          ...infantry,
          nearMiss: { pinSeconds: 0, margin: 0 },
          dive: {
            ...infantry.dive,
            chance: 0,
            fromFire: { ...infantry.dive.fromFire, notice: 0 },
          },
        },
      }),
};
