import { describe, expect, it } from 'vitest';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { SMOKE_LAUNCHER } from '../../../src/sim/defs/weapons';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Walker spike, deployables: the smoke launcher (Brendan's picks).

const SMOKE = SMOKE_LAUNCHER.smoke ?? { radius: 5.5, seconds: 9, thinSeconds: 2.5, ahead: 1.5 };

interface Run {
  readonly simulation: Simulation;
  readonly pops: SimEvents['SmokePopped'][];
  readonly hits: SimEvents['Hit'][];
  readonly run: (ticks: number) => void;
  readonly tick: () => number;
}

/** The player at the origin facing +z (smoke on `utility`), an insurgent 15 u up-field facing it. */
async function field(
  player: (tick: number) => Partial<VehicleCommand>,
  enemy: (tick: number) => Partial<VehicleCommand> = () => ({}),
): Promise<Run> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Field',
      width: 50,
      depth: 50,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: [],
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...PLAYER_TANK, loadout: { ...PLAYER_TANK.loadout, rear: SMOKE_LAUNCHER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({ ...IDLE_COMMAND, ...player(tick) })),
          },
        ),
      );
      sim.world.add(
        createVehicle(
          { ...INSURGENT_TANK, health: 1000 },
          {
            transform: { position: new Vec2(0, 15), heading: Math.PI },
            faction: 'insurgent',
            controller: new ScriptedController((tick) => ({ ...IDLE_COMMAND, ...enemy(tick) })),
          },
        ),
      );
    },
  });
  const pops: SimEvents['SmokePopped'][] = [];
  const hits: SimEvents['Hit'][] = [];
  simulation.events.on('SmokePopped', (event) => pops.push(event));
  simulation.events.on('Hit', (event) => hits.push(event));
  let ticks = 0;
  return {
    simulation,
    pops,
    hits,
    tick: () => ticks,
    run: (count) => {
      for (let i = 0; i < count; i++, ticks++) {
        simulation.tick(new Map());
        simulation.events.flush();
      }
    },
  };
}

function screens(simulation: Simulation): Hazard[] {
  return simulation.world.ofType(Hazard).filter((hazard) => hazard.smoke !== undefined);
}

const FORWARD = { aimPoint: new Vec2(0, 15) };

describe('Smoke launcher', () => {
  it('pops a screen centred on the tank (canisters thrown all round)', async () => {
    const s = await field((tick) => ({ ...FORWARD, fireUtility: tick === 0 }));
    s.run(1);
    const [screen] = screens(s.simulation);
    const player = s.simulation.world.ofType(Vehicle).find((v) => v.faction === 'player');
    const pivot = player?.turretPivot() ?? Vec2.ZERO;
    expect(screen?.transform.position.x).toBeCloseTo(pivot.x, 6);
    expect(screen?.transform.position.z).toBeCloseTo(pivot.z + SMOKE.ahead, 6);
    expect(s.pops).toHaveLength(1);
    expect(s.pops[0]?.radius).toBe(SMOKE.radius);
  });

  it('blocks sight through it both ways, and clears when it is gone', async () => {
    const s = await field((tick) => ({ ...FORWARD, fireUtility: tick === 0 }));
    const queries = s.simulation.queries;
    // Beside both tanks, so only the smoke can block it.
    const across = (): boolean => queries.lineOfSight(new Vec2(-2, 12), new Vec2(-2, -4));
    expect(across()).toBe(true);
    s.run(1);
    expect(across()).toBe(false);
    expect(queries.lineOfSight(new Vec2(-2, -4), new Vec2(-2, 12))).toBe(false);
    // Seeing past it (wide of the cloud) still works.
    expect(queries.lineOfSight(new Vec2(10, 15), new Vec2(10, -5))).toBe(true);
    // `throughSmoke`: is smoke the only thing in the way?
    expect(queries.lineOfSight(new Vec2(-2, 12), new Vec2(-2, -4), { throughSmoke: true })).toBe(
      true,
    );
    s.run(SMOKE.seconds * 60);
    expect(screens(s.simulation)).toHaveLength(0);
    expect(across()).toBe(true);
  });

  it('thins over its last seconds, opening sight lines near its edge first', async () => {
    const s = await field((tick) => ({ ...FORWARD, fireUtility: tick === 0 }));
    const queries = s.simulation.queries;
    // A line 4.5 u to the side of the screen's centre.
    const edge = (): boolean => queries.lineOfSight(new Vec2(-4.5, 20), new Vec2(-4.5, -10));
    s.run(1);
    expect(edge()).toBe(false);
    s.run((SMOKE.seconds - SMOKE.thinSeconds) * 60 + 60);
    expect(edge()).toBe(true);
    expect(screens(s.simulation)).toHaveLength(1);
  });

  it('shots pass through it', async () => {
    const s = await field((tick) => ({
      ...FORWARD,
      fireUtility: tick === 0,
      firePrimary: tick === 30,
    }));
    s.run(120);
    expect(s.hits.length).toBeGreaterThan(0);
  });

  it('holds 2 charges, then the third waits 10 s for one to come back', async () => {
    const presses = new Set([0, 10, 20, 600, 630]);
    const s = await field((tick) => ({ ...FORWARD, fireUtility: presses.has(tick) }));
    s.run(25);
    expect(s.pops).toHaveLength(2);
    s.run(600);
    expect(s.pops).toHaveLength(3);
  });
});
