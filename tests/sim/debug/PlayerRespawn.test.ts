import { describe, expect, it } from 'vitest';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { PlayerRespawn } from '../../../src/sim/debug/PlayerRespawn';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { MACHINE_GUN, MINE_LAYER, SMOKE_LAUNCHER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { PlayerController } from '../../../src/sim/vehicles/controllers/PlayerController';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

const START = { position: Vec2.ZERO, heading: 0 };

async function sandbox(): Promise<Simulation> {
  return new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Field',
      width: 40,
      depth: 40,
      wall: { thickness: 1, height: 2 },
      playerStart: START,
      gates: [],
      pillars: [],
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(PLAYER_TANK, {
          transform: START,
          faction: 'player',
          controller: new PlayerController(1),
        }),
      );
    },
    mode: new PlayerRespawn(1, PLAYER_TANK, START, 2),
  });
}

function players(simulation: Simulation): Vehicle[] {
  return simulation.world.ofType(Vehicle).filter((v) => v.controller instanceof PlayerController);
}

function run(simulation: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    simulation.tick(new Map(), []);
  }
}

describe('PlayerRespawn (sandbox)', () => {
  it('brings your tank back at the start 2 s after it is destroyed', async () => {
    const simulation = await sandbox();
    run(simulation, 1);
    const first = players(simulation)[0];
    if (first === undefined) throw new Error('no player');
    simulation.world.remove(first.id);
    run(simulation, 1);
    expect(players(simulation)).toHaveLength(0);
    run(simulation, 118);
    expect(players(simulation)).toHaveLength(0);
    run(simulation, 3);
    const [next] = players(simulation);
    expect(next?.id).not.toBe(first.id);
    expect(next?.transform.position.distanceTo(START.position)).toBeLessThan(1e-6);
    simulation.dispose();
  });

  it('keeps the weapons you had fitted', async () => {
    const simulation = await sandbox();
    run(simulation, 1);
    const first = players(simulation)[0];
    if (first === undefined) throw new Error('no player');
    first.refit('rear', SMOKE_LAUNCHER);
    run(simulation, 2);
    simulation.world.remove(first.id);
    run(simulation, 130);
    const fitted = players(simulation)[0]?.mounts.find((m) => m.hardpoint.id === 'rear');
    expect(fitted?.weapon.def).toBe(SMOKE_LAUNCHER);
    expect(fitted?.weapon.def).not.toBe(MINE_LAYER);
    simulation.dispose();
  });

  it("comes back even with a picked weapon that doesn't fit its hardpoint's size", async () => {
    // The picker skips the size check: a small machine gun on the large main mount.
    const simulation = await sandbox();
    run(simulation, 1);
    const first = players(simulation)[0];
    if (first === undefined) throw new Error('no player');
    first.refit('main', MACHINE_GUN);
    run(simulation, 2);
    simulation.world.remove(first.id);
    expect(() => run(simulation, 130)).not.toThrow();
    const fitted = players(simulation)[0]?.mounts.find((m) => m.hardpoint.id === 'main');
    expect(fitted?.weapon.def).toBe(MACHINE_GUN);
    simulation.dispose();
  });
});
