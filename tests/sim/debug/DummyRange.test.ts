import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { DummyRange } from '../../../src/sim/debug/DummyRange';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { seconds } from '../physics/overlap';

const ROOM: ArenaDef = {
  name: 'Range',
  width: 40,
  depth: 40,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: Vec2.ZERO, heading: 0 },
  gates: [],
  pillars: [],
  crates: [],
};

const SPOT = { def: INSURGENT_TANK, transform: { position: new Vec2(0, 8), heading: 0 } };

async function range(): Promise<Simulation> {
  return new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: ROOM,
    mode: new DummyRange([SPOT], 2),
  });
}

function run(simulation: Simulation, duration: number): void {
  for (let i = 0; i < seconds(duration); i++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
}

function dummies(simulation: Simulation): Vehicle[] {
  return simulation.world.ofType(Vehicle).filter((vehicle) => vehicle.def === INSURGENT_TANK);
}

/** Stands in for a kill: the dummy is removed at the end of the next tick, as a destroyed vehicle is. */
function destroy(simulation: Simulation, dummy: Vehicle | undefined): void {
  if (dummy === undefined) throw new Error('no dummy');
  simulation.world.remove(dummy.id);
}

describe('DummyRange', () => {
  it('a dummy shot dead leaves a wreck; when it is due back the wreck burns out and it returns there (wrecks plan W1)', async () => {
    const simulation = await range();
    const burnt: number[] = [];
    simulation.events.on('WreckBurntOut', ({ wreck }) => burnt.push(wreck));
    const dummy = dummies(simulation)[0];
    dummy?.health.damage(dummy.health.max);
    destroy(simulation, dummy);
    run(simulation, 0.1);
    const wrecks = (): Prop[] =>
      simulation.world.ofType(Prop).filter((prop) => prop.kind === 'wreck');
    expect(wrecks()).toHaveLength(1);
    run(simulation, 2);
    expect(burnt).toHaveLength(1);
    expect(wrecks()).toEqual([]);
    const [back] = dummies(simulation);
    expect(back?.transform.position.distanceTo(new Vec2(0, 8))).toBeLessThan(0.01);
    simulation.dispose();
  });

  it('spawns its dummies at the start', async () => {
    const simulation = await range();
    expect(dummies(simulation).map((dummy) => dummy.transform.position)).toEqual([new Vec2(0, 8)]);
    simulation.dispose();
  });

  it('a destroyed dummy comes back at its spot after 2 s, not before', async () => {
    const simulation = await range();
    destroy(simulation, dummies(simulation)[0]);
    run(simulation, 1.9);
    expect(dummies(simulation)).toHaveLength(0);
    run(simulation, 0.2);
    const [back] = dummies(simulation);
    expect(back?.transform.position.distanceTo(new Vec2(0, 8))).toBeLessThan(0.01);
    simulation.dispose();
  });

  it('waits while a tank stands on its spot, then comes back once it is clear', async () => {
    const simulation = await range();
    destroy(simulation, dummies(simulation)[0]);
    run(simulation, 0.1);
    const parked = simulation.world.add(
      createVehicle(PLAYER_TANK, {
        transform: { position: new Vec2(1, 8), heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      }),
    );
    run(simulation, 3);
    expect(dummies(simulation)).toHaveLength(0);
    simulation.world.remove(parked.id);
    run(simulation, 0.1);
    expect(dummies(simulation)).toHaveLength(1);
    simulation.dispose();
  });
});
