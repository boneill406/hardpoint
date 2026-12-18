import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { angleDelta } from '../../../src/sim/core/angles';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import {
  FLAME_SOLDIER,
  HOLDS,
  MACHINE_GUNNER,
  RIFLEMAN,
  ROCKET_SOLDIER,
  SOLDIER_CONVERGE_FROM,
} from '../../../src/sim/defs/infantry';
import { PLAYER_SOLDIER, SOLDIER_KITS, SOLDIER_WEAPONS } from '../../../src/sim/defs/playerSoldier';
import { PLAYER_TANK, WALKER } from '../../../src/sim/defs/vehicles';
import { HEAVY_MG } from '../../../src/sim/defs/weapons';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

const DT = 1 / 60;
const GUN: WeaponDef = { ...HEAVY_MG, spread: 0 };
const TWO_GUNS: VehicleDef = { ...WALKER, loadout: { 'right-arm': GUN, 'left-arm': GUN } };

/** A vehicle at the origin facing +z that has aimed at `aimPoint` for two seconds. */
function aiming(def: VehicleDef, aimPoint: Vec2): Vehicle {
  const vehicle = createVehicle(def, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'player',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
  vehicle.applyCommand({ ...IDLE_COMMAND, aimPoint });
  for (let i = 0; i < 120; i++) {
    vehicle.aimTurret(DT);
  }
  return vehicle;
}

/** How far (u) each gun's line of fire passes from `point`. */
function misses(vehicle: Vehicle, point: Vec2): number[] {
  return vehicle.mounts.map((mount) => {
    const toPoint = point.sub(vehicle.muzzlePosition(mount));
    const off = angleDelta(vehicle.launchFacing(mount), toPoint.heading());
    return toPoint.length() * Math.abs(Math.sin(off));
  });
}

describe("a walker's arms converge on the aim point (P48)", () => {
  it.each([
    ['as near as they meet', new Vec2(0, 5)],
    ['off to the side', new Vec2(6, 5)],
    ['across the arena', new Vec2(-4, 24)],
  ])('both guns hit the same spot: %s', (_, point) => {
    for (const miss of misses(aiming(TWO_GUNS, point), point)) {
      expect(miss).toBeCloseTo(0, 6);
    }
  });

  it('aiming closer than 5 u turns them in no further: they still meet at 5 u (P50)', () => {
    for (const z of [4, 1.6]) {
      for (const miss of misses(aiming(TWO_GUNS, new Vec2(0, z)), new Vec2(0, 5))) {
        expect(miss).toBeCloseTo(0, 6);
      }
    }
  });

  it('they swing over several ticks, not at once', () => {
    const vehicle = aiming(TWO_GUNS, new Vec2(0, 24));
    const before = vehicle.mounts[0]?.swing ?? 0;
    vehicle.applyCommand({ ...IDLE_COMMAND, aimPoint: new Vec2(0, 2.5) });
    vehicle.aimTurret(DT);
    expect(Math.abs((vehicle.mounts[0]?.swing ?? 0) - before)).toBeCloseTo(3 * DT, 9);
  });

  it("a tank's guns, side by side on its turret, still fire parallel", () => {
    const vehicle = aiming(PLAYER_TANK, new Vec2(0, 5));
    expect(vehicle.mounts.map((mount) => mount.swing)).toEqual([0, 0, 0]);
  });
});

describe("a soldier's gun, held at his shoulder, meets what he aims at (P1)", () => {
  const SOLDIERS: readonly (readonly [string, VehicleDef, SoldierKit])[] = [
    ['rifleman', RIFLEMAN, 'rifle'],
    ['machine gunner', MACHINE_GUNNER, 'machine-gun'],
    ['rocket soldier', ROCKET_SOLDIER, 'rocket'],
    ['flame soldier', FLAME_SOLDIER, 'flamer'],
    ...SOLDIER_KITS.map((kit): readonly [string, VehicleDef, SoldierKit] => [
      `you with the ${kit}`,
      { ...PLAYER_SOLDIER, loadout: { hands: SOLDIER_WEAPONS[kit] } },
      kit,
    ]),
  ];

  it.each(SOLDIERS)("the %s's shots leave from where he holds his gun", (_, def, kit) => {
    const soldier = aiming(def, new Vec2(0, 1000));
    const [mount] = soldier.mounts;
    if (mount === undefined) throw new Error('unarmed');
    const { right, reach } = HOLDS[kit];
    expect(soldier.muzzlePosition(mount).x).toBeCloseTo(right, 3);
    expect(soldier.muzzlePosition(mount).z).toBeCloseTo(reach, 3);
  });

  it.each(SOLDIERS)("the %s's line of fire passes through his aim point", (_, def) => {
    for (const point of [new Vec2(0, 1.5), new Vec2(0, 12), new Vec2(3, 4), new Vec2(-8, 20)]) {
      for (const miss of misses(aiming(def, point), point)) {
        expect(miss, `${point.x}, ${point.z}`).toBeLessThan(1e-3);
      }
    }
  });

  it('nearer than 0.8 u it turns in no further', () => {
    const near = aiming(RIFLEMAN, new Vec2(0, 0.5)).mounts[0]?.swing ?? 0;
    const meeting = aiming(RIFLEMAN, new Vec2(0, SOLDIER_CONVERGE_FROM)).mounts[0]?.swing ?? 0;
    expect(near).toBeCloseTo(meeting, 9);
    expect(near).toBeLessThan(0);
  });
});
