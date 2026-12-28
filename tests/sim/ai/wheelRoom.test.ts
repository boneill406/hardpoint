import { describe, expect, it } from 'vitest';
import { alongArc, arcBlocked, rearBlocked } from '../../../src/sim/ai/wheelRoom';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLEMAN } from '../../../src/sim/defs/infantry';
import { INSURGENT_TANK, SCOUT } from '../../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';

// Playtest E14: a wheeled vehicle looks along the arc it is about to drive.

/** A yard with one crate, 1.6 u square, centered 2.2 u ahead (+z) of the origin. */
const YARD: ArenaDef = {
  name: 'Yard',
  width: 30,
  depth: 30,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: new Vec2(-10, -10), heading: 0 },
  gates: [],
  pillars: [],
  crates: [{ center: new Vec2(0, 2.2), width: 1.6, depth: 1.6 }],
};

async function yard(): Promise<Simulation> {
  return new Simulation({ seed: 1, physics: await RapierPhysicsWorld.create(), arena: YARD });
}

function place(simulation: Simulation, def: VehicleDef, position: Vec2, heading: number): Vehicle {
  const vehicle = simulation.world.add(
    createVehicle(def, {
      transform: { position, heading },
      faction: 'insurgent',
      controller: new ScriptedController(() => IDLE_COMMAND),
    }),
  );
  simulation.tick(new Map()); // bodies made, so casts see them
  return vehicle;
}

describe('alongArc', () => {
  it('runs straight along the heading with no curvature', () => {
    const point = alongArc(Vec2.ZERO, 0, 0, 3);
    expect(point.x).toBeCloseTo(0, 9);
    expect(point.z).toBeCloseTo(3, 9);
  });

  it('a quarter turn clockwise of radius 2 ends 2 ahead and 2 to the right (+x)', () => {
    const point = alongArc(Vec2.ZERO, 0, 1 / 2, Math.PI);
    expect(point.x).toBeCloseTo(2, 9);
    expect(point.z).toBeCloseTo(2, 9);
  });
});

describe('arcBlocked', () => {
  it('a scout nosed at a crate 0.3 u off sees it, steering either way: its tightest arc still meets it', async () => {
    const simulation = await yard();
    const scout = place(simulation, SCOUT, new Vec2(0, 2.2 - 0.8 - 1.075 - 0.3), 0);
    for (const turn of [-1, 0, 1]) {
      expect(arcBlocked(simulation.queries, scout, turn, 0.8)).toBe(true);
    }
    simulation.dispose();
  });

  it('beside the crate, turning away from it is clear and turning into it is not', async () => {
    const simulation = await yard();
    // Its center 0.9 u left of the crate's side (0.25 u clear), a little short of it, facing past it.
    const scout = place(simulation, SCOUT, new Vec2(-0.8 - 0.9, 0.6), 0);
    expect(arcBlocked(simulation.queries, scout, 0, 0.8)).toBe(false);
    expect(arcBlocked(simulation.queries, scout, -1, 0.8)).toBe(false);
    expect(arcBlocked(simulation.queries, scout, 1, 0.8)).toBe(true);
    simulation.dispose();
  });

  it('a soldier ahead doesn’t count: wheels drive through him', async () => {
    const simulation = await yard();
    const scout = place(simulation, SCOUT, new Vec2(6, 0), 0);
    place(simulation, RIFLEMAN, new Vec2(6, 1.6), 0);
    expect(arcBlocked(simulation.queries, scout, 0, 0.8)).toBe(false);
    simulation.dispose();
  });

  it('never for a tank on tracks: it can pivot', async () => {
    const simulation = await yard();
    const tank = place(simulation, INSURGENT_TANK, new Vec2(0, 2.2 - 0.8 - 1.4), 0);
    expect(arcBlocked(simulation.queries, tank, 0, 0.8)).toBe(false);
    simulation.dispose();
  });
});

describe('rearBlocked', () => {
  it('sees a crate just behind the tail, and nothing with open floor behind', async () => {
    const simulation = await yard();
    const backed = place(simulation, SCOUT, new Vec2(0, 2.2 + 0.8 + 1.075 + 0.3), 0);
    const open = place(simulation, SCOUT, new Vec2(8, 0), 0);
    expect(rearBlocked(simulation.queries, backed, 0.8)).toBe(true);
    expect(rearBlocked(simulation.queries, open, 0.8)).toBe(false);
    simulation.dispose();
  });
});
