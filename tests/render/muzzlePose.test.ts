import { describe, expect, it } from 'vitest';
import { HEAVY_TANK_MG, SCOUT_MG } from '../../src/sim/defs/enemyWeapons';
import {
  gunHeight,
  launchPitch,
  muzzleExit,
  straightExit,
  pitchToward,
  stepPitch,
  tiltedMuzzle,
} from '../../src/render/views/muzzlePose';
import { arcHeight, lobApex } from '../../src/sim/combat/landing';
import type { WeaponDef } from '../../src/sim/combat/WeaponDef';
import { HEAVY_TANK, PLAYER_TANK, SCOUT, WALKER } from '../../src/sim/defs/vehicles';
import * as guns from '../../src/sim/defs/weapons';
import type { VehicleDef } from '../../src/sim/vehicles/VehicleDef';

function heightOn(vehicle: VehicleDef, hardpoint: string, weapon: WeaponDef): number {
  const found = vehicle.hardpoints.find((candidate) => candidate.id === hardpoint);
  if (found === undefined) {
    throw new Error(`no hardpoint ${hardpoint}`);
  }
  return gunHeight(vehicle, found, weapon);
}

describe('gunHeight', () => {
  it('is each hardpoint’s own height, whatever the gun fires', () => {
    expect(heightOn(PLAYER_TANK, 'main', guns.LIGHT_CANNON)).toBeCloseTo(0.87, 9);
    expect(heightOn(PLAYER_TANK, 'main', guns.CHAIN_GUN)).toBeCloseTo(0.87, 9);
    expect(heightOn(PLAYER_TANK, 'coax', guns.MACHINE_GUN)).toBeCloseTo(0.82, 9);
    expect(heightOn(HEAVY_TANK, 'coax', HEAVY_TANK_MG)).toBeCloseTo(1.17, 9);
    expect(heightOn(SCOUT, 'roof', SCOUT_MG)).toBeCloseTo(0.95, 9);
  });

  it('is higher for pods, which ride above the axis', () => {
    expect(heightOn(PLAYER_TANK, 'main', guns.MISSILE_POD)).toBeCloseTo(0.97, 9);
    expect(heightOn(WALKER, 'left-arm', guns.MISSILE_POD)).toBeCloseTo(0.95, 9);
  });

  it('is the roof for something thrown from the turret', () => {
    expect(heightOn(PLAYER_TANK, 'rear', guns.EMP_LAUNCHER)).toBeGreaterThan(1);
  });
});

describe('launchPitch', () => {
  it('is level for guns that fire straight', () => {
    expect(launchPitch(guns.LIGHT_CANNON, 10)).toBe(0);
    expect(launchPitch(guns.HEAVY_ROCKET, 10)).toBe(0);
  });

  it.each([guns.GRENADE_LAUNCHER, guns.FLAME_PROJECTOR, guns.MORTAR])(
    "$name points along its arc's first stretch at long range",
    (weapon) => {
      const { arc, radius } = weapon.projectile;
      if (arc === undefined) {
        throw new Error('not lobbed');
      }
      const apex = lobApex(arc, arc.maxRange);
      const shape = { launchHeight: arc.launchHeight, landHeight: radius, apex };
      const t = 1e-5;
      const slope = (arcHeight(shape, t) - arc.launchHeight) / (arc.maxRange * t);
      expect(Math.tan(launchPitch(weapon, arc.maxRange))).toBeCloseTo(slope, 3);
    },
  );

  it('tips a grenade launcher up for near targets and down for far ones', () => {
    const near = launchPitch(guns.GRENADE_LAUNCHER, 4);
    const far = launchPitch(guns.GRENADE_LAUNCHER, 14);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0.3);
  });

  it('holds at the ends of its range, and at the longest with no aim', () => {
    const { GRENADE_LAUNCHER: gun } = guns;
    expect(launchPitch(gun, 1)).toBe(launchPitch(gun, 4));
    expect(launchPitch(gun, 40)).toBe(launchPitch(gun, 14));
    expect(launchPitch(gun, undefined)).toBe(launchPitch(gun, 14));
  });

  it('never stands a mortar upright', () => {
    expect(launchPitch(guns.MORTAR, 8)).toBeLessThanOrEqual(1.2);
  });
});

describe('tiltedMuzzle', () => {
  it('is the sim’s muzzle when level, and higher and further back when tipped', () => {
    expect(tiltedMuzzle(0.87, 0.6, 0)).toEqual({ height: 0.87, setback: 0, pitch: 0 });
    const tipped = tiltedMuzzle(0.87, 0.6, Math.PI / 3);
    expect(tipped.height).toBeCloseTo(0.87 + 0.6 * Math.sin(Math.PI / 3), 9);
    expect(tipped.setback).toBeCloseTo(0.3, 9);
    expect(tipped.pitch).toBe(Math.PI / 3);
  });
});

describe('muzzleExit and stepPitch', () => {
  it('leaves along its barrel and joins the sim’s path level with it', () => {
    expect(muzzleExit(-0.2, 0.04, 0, 5)).toEqual({ rise: -0.2, left: 1, slope: 0.04 });
    expect(muzzleExit(-0.2, 0.04, 5, 5)).toEqual({ rise: 0, left: 0, slope: 0 });
    expect(muzzleExit(-0.2, 0.04, 9, 5)).toEqual({ rise: 0, left: 0, slope: 0 });
    // Its slope is how its height changes on the way.
    const step = 1e-4;
    const climbed =
      muzzleExit(-0.2, 0.04, 2 + step, 5).rise - muzzleExit(-0.2, 0.04, 2 - step, 5).rise;
    expect(muzzleExit(-0.2, 0.04, 2, 5).slope).toBeCloseTo(climbed / (2 * step), 6);
  });

  it('keeps a rocket on its tube’s line until its tail is out (Brendan, 2026-12-18)', () => {
    // A level tube 0.2 u below the rocket's path; the rocket is 0.34 u long.
    const out = muzzleExit(-0.2, 0, 0.34, 5);
    expect(out.rise + 0.2).toBeLessThan(0.006);
    expect(Math.abs(out.slope)).toBeLessThan(0.03);
  });

  it('is on the sim’s path when there is no way to ease', () => {
    expect(muzzleExit(-0.2, 0.04, 0, 0)).toEqual({ rise: 0, left: 0, slope: 0 });
  });

  it('tips most of the way in a fifth of a second without passing the target', () => {
    let pitch = 0;
    for (let i = 0; i < 12; i++) {
      pitch = stepPitch(pitch, 1, 1 / 60);
    }
    expect(pitch).toBeGreaterThan(0.9);
    expect(pitch).toBeLessThan(1);
  });
});

describe('pitchToward', () => {
  it('tips up toward a spot above the muzzle and down toward one below it', () => {
    expect(pitchToward(0.7, 0.8, 10)).toBeCloseTo(Math.atan2(0.1, 10), 9);
    expect(pitchToward(0.9, 0.8, 2)).toBeLessThan(0);
  });

  it('stays level for a spot nearer than the gun is long', () => {
    expect(pitchToward(0.7, 0.8, 0.3)).toBe(0);
  });
});

describe('straightExit', () => {
  it('runs in a straight line from the muzzle to its flying height where it was aimed, then level', () => {
    expect(straightExit(0.3, 0, 15)).toEqual({ rise: 0.3, left: 1, slope: -0.02 });
    const halfway = straightExit(0.3, 7.5, 15);
    expect(halfway.rise).toBeCloseTo(0.15);
    expect(halfway.slope).toBeCloseTo(-0.02);
    expect(straightExit(0.3, 15, 15)).toEqual({ rise: 0, left: 0, slope: 0 });
    expect(straightExit(0.3, 20, 15)).toEqual({ rise: 0, left: 0, slope: 0 });
  });

  it('climbs the same way from a muzzle drawn below its flying height', () => {
    expect(straightExit(-0.2, 5, 10).rise).toBeCloseTo(-0.1);
    expect(straightExit(-0.2, 5, 10).slope).toBeCloseTo(0.02);
  });
});
