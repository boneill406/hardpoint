import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { MACHINE_GUN, MISSILE_POD } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { FakePhysicsWorld } from '../physics/FakePhysicsWorld';
import { CANNON_TANK, TEST_CANNON } from '../vehicles/testVehicles';

// Walker spike weapon picker: a debug refit swaps a weapon mid-run, inside a tick.

const ROOM: ArenaDef = {
  name: 'Range',
  width: 60,
  depth: 60,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: Vec2.ZERO, heading: 0 },
  gates: [],
  pillars: [],
  crates: [],
};

function playerTank(firePrimary = false): Vehicle {
  return createVehicle(CANNON_TANK, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'player',
    controller: new ScriptedController(() => ({ ...IDLE_COMMAND, firePrimary })),
  });
}

describe('Vehicle.refit', () => {
  it('replaces the weapon on that hardpoint, keeping hardpoint order, size check skipped', () => {
    const tank = playerTank();
    tank.refit('main', MISSILE_POD);
    tank.refit('coax', TEST_CANNON); // a large gun on the small coax: debug allows it
    expect(tank.mounts.map((mount) => [mount.hardpoint.id, mount.weapon.def.name])).toEqual([
      ['main', 'Missile pod'],
      ['coax', 'Cannon'],
    ]);
  });

  it('rejects a hardpoint the chassis does not have', () => {
    expect(() => playerTank().refit('left-arm', MACHINE_GUN)).toThrow(RangeError);
  });
});

describe('Simulation debug refit', () => {
  it('swaps the weapon inside the tick, announces it, and the new gun fires at once', async () => {
    const simulation = new Simulation({
      seed: 1,
      physics: await RapierPhysicsWorld.create(),
      arena: ROOM,
      populate: (sim) => sim.world.add(playerTank(true)),
    });
    const refits: SimEvents['VehicleRefitted'][] = [];
    const shots: SimEvents['ShotFired'][] = [];
    simulation.events.on('VehicleRefitted', (refit) => refits.push(refit));
    simulation.events.on('ShotFired', (shot) => shots.push(shot));
    simulation.tick(new Map(), [
      { kind: 'refit', vehicle: 1, hardpoint: 'main', weapon: MACHINE_GUN },
    ]);
    for (let i = 0; i < 30; i++) {
      simulation.tick(new Map());
    }
    simulation.events.flush();
    expect(refits).toEqual([{ vehicle: 1, hardpoint: 'main', weapon: 'Machine gun' }]);
    // 12 rounds/s from the main hardpoint, not one cannon shell.
    expect(shots.filter((shot) => shot.hardpoint === 'main').length).toBeGreaterThan(4);
    expect(new Set(shots.map((shot) => shot.weapon))).toEqual(new Set(['Machine gun']));
    simulation.dispose();
  });

  it('rebuilds the barrel colliders: a refit to a gun whose barrel does not collide removes it', () => {
    const physics = new FakePhysicsWorld();
    const simulation = new Simulation({
      seed: 1,
      physics,
      populate: (sim) => sim.world.add(playerTank()),
    });
    simulation.tick(new Map());
    const before = physics.barrels.size;
    simulation.tick(new Map(), [
      { kind: 'refit', vehicle: 1, hardpoint: 'main', weapon: MISSILE_POD },
    ]);
    expect(before).toBe(2);
    // The old body (and its barrels) is gone; the new one carries the coax barrel only.
    expect(physics.barrels.size).toBe(1);
  });

  it("rebuilds them after a refit the mode made (a card's gun), on the next tick", () => {
    const physics = new FakePhysicsWorld();
    const tank = playerTank();
    const simulation = new Simulation({ seed: 1, physics, populate: (sim) => sim.world.add(tank) });
    simulation.tick(new Map());
    tank.refit('main', MISSILE_POD);
    simulation.tick(new Map());
    expect(physics.barrels.size).toBe(1);
  });
});
