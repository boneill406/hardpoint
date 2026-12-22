import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Matrix, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import type { ArmAngles } from '../../../src/render/views/infantry/armReach';
import { handsOn, gunOf, parseGunModels } from '../../../src/render/views/infantry/gunModels';
import {
  ARM_SIDES,
  armReaches,
  type ArmSide,
  heldArms,
} from '../../../src/render/views/infantry/heldArms';
import {
  type Angles,
  type FullPose,
  modelRig,
  placeJoints,
} from '../../../src/render/views/infantry/rig';
import { type Joint, JOINTS } from '../../../src/render/views/infantry/soldierBody';
import { parseSoldierModel } from '../../../src/render/views/infantry/soldierModel';
import { HOLDS } from '../../../src/sim/defs/infantry';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';

const MODELS = join(__dirname, '../../../public/models');
const read = (file: string): unknown =>
  JSON.parse(readFileSync(join(MODELS, file), 'utf8')) as unknown;
const model = parseSoldierModel(read('soldier.json'));
const guns = parseGunModels(read('guns.json'));
const rig = modelRig(model.arms);
const SOLDIERS = (['insurgent', 'player'] as const).flatMap((faction) =>
  SOLDIER_KITS.map((kit) => [faction, kit] as const),
);

/** Where each fist closes with his arms held so. */
function fists(held: Partial<Record<ArmSide, ArmAngles>>): Record<ArmSide, Vector3> {
  const pose = Object.fromEntries(JOINTS.map((joint): [Joint, Angles] => [joint, [0, 0, 0]]));
  for (const side of ARM_SIDES) {
    const angles = held[side];
    if (angles !== undefined) {
      pose[`arm-${side}`] = angles.arm;
      pose[`forearm-${side}`] = angles.forearm;
      pose[`hand-${side}`] = angles.hand;
    }
  }
  const placed = placeJoints(pose as FullPose, Vector3.Zero(), rig);
  const fistOf = (side: ArmSide): Vector3 => {
    const { fist, wrist } = model.arms[side];
    const local = new Vector3(fist[0] - wrist[0], fist[1] - wrist[1], fist[2] - wrist[2]);
    return Vector3.TransformCoordinates(local, placed.get(`hand-${side}`) as Matrix);
  };
  return { left: fistOf('left'), right: fistOf('right') };
}

describe('heldArms (soldier models M3c)', () => {
  it.each(SOLDIERS)('closes the %s %s soldier’s fists on his gun’s grips', (faction, kit) => {
    const reaches = armReaches(guns, faction, kit);
    const closed = fists(heldArms(model.arms, guns, faction, kit));
    expect(Object.keys(reaches).length).toBeGreaterThan(0);
    for (const side of ARM_SIDES) {
      const fist = reaches[side]?.fist;
      if (fist !== undefined) {
        const label = `${faction} ${kit} ${side}`;
        expect(Vector3.Distance(closed[side], new Vector3(...fist)), label).toBeLessThan(0.001);
      }
    }
  });

  it.each(SOLDIERS)(
    'keeps the %s %s soldier’s hands a fist apart, never through each other',
    (faction, kit) => {
      const { left, right } = fists(heldArms(model.arms, guns, faction, kit));
      expect(Vector3.Distance(left, right), `${faction} ${kit}`).toBeGreaterThan(0.025);
    },
  );

  it.each(SOLDIERS)(
    'puts the %s %s soldier’s left hand under a shouldered gun, within its length',
    (faction, kit) => {
      const id = gunOf(faction, kit);
      const support = id === undefined ? undefined : handsOn(guns[id], id, kit).support;
      if (id === undefined || support === undefined) {
        return;
      }
      const { height, reach } = HOLDS[kit];
      const [, y, z] = support;
      // Under the bore, by no more than a hand's depth below a handguard.
      expect(y).toBeLessThan(height);
      expect(y).toBeGreaterThan(height - 0.06);
      // Ahead of his right hand, short of the muzzle.
      expect(z).toBeGreaterThan(handsOn(guns[id], id, kit).grip[2] + 0.05);
      expect(z).toBeLessThan(reach - 0.05);
    },
  );
});
