import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { PLASMA_CASTER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, energy: plasma bolts deal ×1.0 whatever face they hit,
// and break crates (Brendan, until crates have health).

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };

interface Setup {
  /** The target's heading: π faces the shooter (front), 0 faces away (rear). */
  readonly targetHeading?: number;
  readonly crates?: ArenaDef['crates'];
  /** A second tank beside the first, for the splash. */
  readonly bystander?: Vec2;
}

interface Run {
  readonly hits: SimEvents['Hit'][];
  readonly destroyed: SimEvents['EntityDestroyed'][];
}

/** One bolt (the trigger held a single tick) at a tank 10 u ahead. */
async function cast(setup: Setup, ticks = 60): Promise<Run> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Range',
      width: 40,
      depth: 40,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: [],
      crates: setup.crates ?? [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: PLASMA_CASTER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: new Vec2(0, 20),
              firePrimary: tick === 0,
            })),
          },
        ),
      );
      if (setup.bystander !== undefined) {
        sim.world.add(
          createVehicle(TOUGH, {
            transform: { position: setup.bystander, heading: Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
      sim.world.add(
        createVehicle(TOUGH, {
          // Offset a little so the bolt meets the hull, not the target's barrel.
          transform: { position: new Vec2(0.4, 10), heading: setup.targetHeading ?? Math.PI },
          faction: 'insurgent',
          controller: new ScriptedController(() => IDLE_COMMAND),
        }),
      );
    },
  });
  const hits: SimEvents['Hit'][] = [];
  const destroyed: SimEvents['EntityDestroyed'][] = [];
  simulation.events.on('Hit', (hit) => hits.push(hit));
  simulation.events.on('EntityDestroyed', (event) => destroyed.push(event));
  for (let tick = 0; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return { hits, destroyed };
}

describe('plasma caster (real Rapier)', () => {
  it('a bolt on the front armor deals the full 30, not ×0.65', async () => {
    const { hits } = await cast({ targetHeading: Math.PI });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.splash).not.toBe(true);
    expect(hits[0]?.face).toBe('front');
    expect(hits[0]?.damage).toBeCloseTo(PLASMA_CASTER.damage, 9);
  });

  it('a bolt on the rear armor deals 30 too, not ×1.25', async () => {
    const { hits } = await cast({ targetHeading: 0 });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.face).toBe('rear');
    expect(hits[0]?.damage).toBeCloseTo(PLASMA_CASTER.damage, 9);
  });

  it('splashes a tank beside the one it hits, less than a direct hit', async () => {
    const { hits } = await cast({ bystander: new Vec2(-2, 10) });
    const splash = hits.filter((hit) => hit.splash === true);
    expect(hits.filter((hit) => hit.splash !== true)).toHaveLength(1);
    expect(splash).toHaveLength(1);
    expect(splash[0]?.damage).toBeGreaterThan(0);
    expect(splash[0]?.damage).toBeLessThan(PLASMA_CASTER.splash?.damage ?? 0);
  });

  it('breaks a crate in its path, which then stops it', async () => {
    const { hits, destroyed } = await cast({
      crates: [{ center: new Vec2(0, 5), width: 1.5, depth: 1.5 }],
    });
    // Arena props are numbered first: the crate is entity 1 (the bolt, removed too, is reported as well).
    expect(destroyed).toContainEqual({ id: 1 });
    expect(hits).toEqual([]);
  });
});
