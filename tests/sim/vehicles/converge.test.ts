import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { angleDelta } from '../../../src/sim/core/angles';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { PLAYER_TANK, WALKER } from '../../../src/sim/defs/vehicles';
import { HEAVY_MG } from '../../../src/sim/defs/weapons';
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
