import { HOLDS } from '../../../sim/defs/infantry';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { type ArmAngles, type ArmReach, type ArmRest, reachArm } from './armReach';
import { gunOf, type GunModels, gripOf, handsOn } from './gunModels';

type Point = readonly [number, number, number];

export type ArmSide = 'left' | 'right';
export const ARM_SIDES: readonly ArmSide[] = ['left', 'right'];

/**
 * Which way each elbow points with a gun at his shoulder (u): as the mesh was
 * baked (`fit_soldier.py` GRIP), so his arms move only as far as a gun asks.
 */
const SHOULDERED: Readonly<Record<ArmSide, Point>> = {
  right: [0.21, 0.58, 0],
  left: [-0.1, 0.55, 0.12],
};

/**
 * The middle of his right fist against a shouldered gun's grip point (u):
 * where it closed when the guns were fitted to his hands (M4). His fist is
 * taller than the grip and the gun sits in its lower part (`HANDS`).
 */
const ON_GRIP: Point = [0.0045, -0.015, 0.0055];

/**
 * His left hand under a handguard or a tube: palm up and a little in toward
 * the gun's line, knuckles along it, so his fingers curl up its far side and
 * his thumb lies along the near one (M3c).
 */
const SUPPORT = { palm: [0.3, 1, 0], wraps: [0, 0, 1] } as const;

/** A pistol's grip, top to bottom: raked back about 22° off upright, as a Glock's is. */
const PISTOL_GRIP: Point = [0, -0.93, -0.37];

/**
 * A pistol out in both hands (M4): his elbows out and a little down, the right
 * palm facing in round the grip, the left hand against it from the left, palm
 * in, its fist a fist's width from the right's and a little lower and ahead.
 * Both hands' knuckles lie along the grip (M3c): the right's fingers curl round
 * its front, the left's round the right's fingers.
 */
const PISTOL = {
  right: { elbow: [0.18, 0.64, 0.06], palm: [-1, -0.1, 0], wraps: PISTOL_GRIP },
  left: {
    elbow: [-0.1, 0.62, 0.05],
    palm: [1, 0.3, 0],
    wraps: PISTOL_GRIP,
    fromRight: [-0.028, -0.008, 0.006],
  },
} as const;

/**
 * Where his hands go on what this soldier carries (soldier models M3c): on a
 * gun from the weapon pack, its grips (`handsOn`); on the rocket tube and the
 * flame projector built in code (`soldierBody` gun()), under them. A hand left
 * out stays as baked.
 */
export function armReaches(
  guns: GunModels,
  faction: Faction,
  kit: SoldierKit,
): Partial<Record<ArmSide, ArmReach>> {
  if (kit === 'rocket') {
    // The tube (4 cm round) rides his right shoulder: the right fist round its upright grip,
    // 6 cm under it at 0.17 u, the left palm up against its underside, ahead.
    const { right: x, height: y } = HOLDS.rocket;
    return {
      right: {
        fist: [x, y - 0.06, 0.17],
        elbow: [0.21, 0.6, 0.05],
        palm: [-1, 0.3, 0],
        wraps: [0, -1, 0],
      },
      left: { fist: [x - 0.01, y - 0.052, 0.27], elbow: [-0.06, 0.6, 0.12], ...SUPPORT },
    };
  }
  if (kit === 'flamer') {
    // The right hand stays on the projector's body; the left goes under its tube and hose.
    const { right: x, height: y } = HOLDS.flamer;
    return { left: { fist: [x, y - 0.04, 0.29], elbow: SHOULDERED.left, ...SUPPORT } };
  }
  const id = gunOf(faction, kit);
  if (id === undefined) {
    return {};
  }
  const { grip, support } = handsOn(guns[id], id, kit);
  if (gripOf(faction, kit) === 'pistol' || support === undefined) {
    return {
      right: { fist: grip, ...PISTOL.right },
      left: {
        fist: plus(grip, PISTOL.left.fromRight),
        elbow: PISTOL.left.elbow,
        palm: PISTOL.left.palm,
        wraps: PISTOL.left.wraps,
      },
    };
  }
  return {
    right: { fist: plus(grip, ON_GRIP), elbow: SHOULDERED.right },
    left: { fist: support, elbow: SHOULDERED.left, ...SUPPORT },
  };
}

/**
 * The model soldier's arms holding what he carries: each arm's joint angles
 * against the baked pose, worked out once per soldier (his gun is fixed in his
 * hands while he lives).
 */
export function heldArms(
  arms: Readonly<Record<ArmSide, ArmRest>>,
  guns: GunModels,
  faction: Faction,
  kit: SoldierKit,
): Partial<Record<ArmSide, ArmAngles>> {
  const reaches = armReaches(guns, faction, kit);
  const held: Partial<Record<ArmSide, ArmAngles>> = {};
  for (const side of ARM_SIDES) {
    const reach = reaches[side];
    if (reach !== undefined) {
      held[side] = reachArm(arms[side], reach);
    }
  }
  return held;
}

function plus(a: Point, b: Point): Point {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
