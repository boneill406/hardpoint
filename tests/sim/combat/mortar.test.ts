import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { MORTAR } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, launchers: the mortar against real Rapier.

const TICK = 1 / 60;

interface Setup {
  readonly aim: Vec2;
  /** Full throttle until this tick, then stopped. 0: never moves. */
  readonly driveUntil?: number;
  readonly pillars?: ArenaDef['pillars'];
  readonly target?: Vec2;
  readonly seed?: number;
}

interface Result {
  readonly firedAt: number[];
  readonly explosions: { readonly tick: number; readonly point: Vec2 }[];
  readonly hits: SimEvents['Hit'][];
}

/** A tank at the origin facing +z with the mortar, trigger held throughout. */
async function shell(setup: Setup, seconds = 4): Promise<Result> {
  const simulation = new Simulation({
    seed: setup.seed ?? 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Range',
      width: 80,
      depth: 80,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: setup.pillars ?? [],
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: MORTAR } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              throttle: tick < (setup.driveUntil ?? 0) ? 1 : 0,
              aimPoint: setup.aim,
              firePrimary: true,
            })),
          },
        ),
      );
      if (setup.target !== undefined) {
        sim.world.add(
          createVehicle(INSURGENT_TANK, {
            transform: { position: setup.target, heading: Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
    },
  });
  const result: Result = { firedAt: [], explosions: [], hits: [] };
  let tick = 0;
  simulation.events.on('ShotFired', () => result.firedAt.push(tick));
  simulation.events.on('Explosion', ({ point }) => result.explosions.push({ tick, point }));
  simulation.events.on('Hit', (hit) => result.hits.push(hit));
  for (; tick < Math.round(seconds / TICK); tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return result;
}

describe('mortar (real Rapier)', () => {
  it('planted, it fires at once and then every 5 s', async () => {
    const { firedAt } = await shell({ aim: new Vec2(0, 20) }, 11);
    expect(firedAt).toEqual([29, 329, 629]); // settles for 0.5 s first (30 ticks)
  });

  it('while moving it holds fire, then fires 0.5 s after the tank has stopped', async () => {
    const moving = await shell({ aim: new Vec2(0, 20), driveUntil: 60 });
    const first = moving.firedAt[0] ?? 0;
    // Braking from full speed takes a moment, then 0.5 s of standing still.
    expect(first).toBeGreaterThan(60 + 30);
    expect(first).toBeLessThan(60 + 30 + 40);
  });

  it('lands near the aim point after a flight that grows with range', async () => {
    const { firedAt, explosions } = await shell({ aim: new Vec2(0, 20) });
    const [blast] = explosions;
    const fired = firedAt[0] ?? 0;
    // 20 u is 44% of the way from 8 to 35: 1.5 + 0.7 × 0.44 ≈ 1.81 s.
    expect(((blast?.tick ?? 0) - fired) / 60).toBeCloseTo(1.81, 1);
    // Scatter at 20 u: up to 1.5 × 20 / 35 ≈ 0.86 u.
    expect(blast?.point.distanceTo(new Vec2(0, 20))).toBeLessThan(0.9);
  });

  it('scatter differs from shot to shot, and by seed', async () => {
    const a = await shell({ aim: new Vec2(0, 34), seed: 1 }, 7);
    const b = await shell({ aim: new Vec2(0, 34), seed: 2 }, 7);
    const [first, second] = a.explosions.map((e) => e.point);
    expect(first?.distanceTo(second ?? Vec2.ZERO)).toBeGreaterThan(0.01);
    expect(first?.distanceTo(b.explosions[0]?.point ?? Vec2.ZERO)).toBeGreaterThan(0.01);
    for (const { point } of a.explosions) {
      expect(point.distanceTo(new Vec2(0, 34))).toBeLessThan(1.5);
    }
  });

  it('cannot shell anything closer than 8 u: it lands at 8', async () => {
    const { explosions } = await shell({ aim: new Vec2(0, 3) });
    const z = explosions[0]?.point.z ?? 0;
    expect(z).toBeGreaterThan(8.5); // 8 u beyond the muzzle, give or take scatter
    expect(z).toBeLessThan(10.5);
  });

  it('its high arc clears a pillar mid-way', async () => {
    const pillar = { center: new Vec2(0, 10), width: 1.5, depth: 1.5 };
    const { explosions } = await shell({ aim: new Vec2(0, 20), pillars: [pillar] });
    expect(explosions[0]?.point.z).toBeGreaterThan(18);
  });

  it('a shell landing on a tank deals close to its full 42', async () => {
    const { hits } = await shell({ aim: new Vec2(0, 20), target: new Vec2(0, 20) });
    expect(hits[0]).toMatchObject({ target: 2, splash: true });
    expect(hits[0]?.damage).toBeGreaterThan(38);
  });
});
