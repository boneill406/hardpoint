import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { GRENADE_LAUNCHER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, launchers: the grenade launcher against real Rapier.

const TICK = 1 / 60;

function room(crates: ArenaDef['crates'] = [], pillars: ArenaDef['pillars'] = []): ArenaDef {
  return {
    name: 'Range',
    width: 60,
    depth: 60,
    wall: { thickness: 1, height: 2 },
    playerStart: { position: Vec2.ZERO, heading: 0 },
    gates: [],
    pillars,
    crates,
  };
}

interface Setup {
  readonly aim: Vec2;
  /** Ticks (from 0) the trigger is held for. */
  readonly holdTicks: number;
  readonly crates?: ArenaDef['crates'];
  readonly pillars?: ArenaDef['pillars'];
  /** An idle insurgent here, side-on (its barrel pointing away across the shot). */
  readonly target?: Vec2;
}

interface Result {
  /** Each blast and the tick it went off. */
  readonly explosions: { readonly tick: number; readonly point: Vec2 }[];
  readonly hits: SimEvents['Hit'][];
}

/** A tank at the origin facing +z with the grenade launcher, firing once at `aim`. */
async function lob(setup: Setup, seconds = 4): Promise<Result> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: room(setup.crates, setup.pillars),
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: GRENADE_LAUNCHER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim,
              firePrimary: tick < setup.holdTicks,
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
  const explosions: Result['explosions'] = [];
  const hits: Result['hits'] = [];
  let tick = 0;
  simulation.events.on('Explosion', ({ point }) => explosions.push({ tick, point }));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  for (; tick < Math.round(seconds / TICK); tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return { explosions, hits };
}

describe('grenade launcher (real Rapier)', () => {
  it('a tap lands near the aim point, rolls a little, and goes off 1 s after firing', async () => {
    const { explosions } = await lob({ aim: new Vec2(0, 9), holdTicks: 3 });
    expect(explosions).toHaveLength(1);
    const [blast] = explosions;
    expect(blast?.tick).toBe(59); // fired on tick 0; the 1 s fuse runs out on the 60th tick
    // Landed ~9 u out (the muzzle is ahead of the hull centre), then rolled on a little.
    expect(blast?.point.z).toBeGreaterThan(9);
    expect(blast?.point.z).toBeLessThan(11.5);
  });

  it('held, it stays live until the trigger is let go', async () => {
    const { explosions } = await lob({ aim: new Vec2(0, 9), holdTicks: 120 });
    expect(explosions.map((e) => e.tick)).toEqual([120]); // let go on tick 120: it goes off that tick
  });

  it('held past 3 s, it goes off by itself', async () => {
    const { explosions } = await lob({ aim: new Vec2(0, 9), holdTicks: 400 }, 5);
    expect(explosions.map((e) => e.tick)).toEqual([179]);
  });

  it('flies over a crate in the way and comes down behind it', async () => {
    const crate = { center: new Vec2(0, 5), width: 1.5, depth: 1.5 };
    const { explosions } = await lob({ aim: new Vec2(0, 9), holdTicks: 3, crates: [crate] });
    expect(explosions[0]?.point.z).toBeGreaterThan(6);
  });

  it('a pillar in the way stops it: it comes down at the pillar and bounces back', async () => {
    const pillar = { center: new Vec2(0, 6), width: 1.5, depth: 1.5 };
    const { explosions } = await lob({ aim: new Vec2(0, 10), holdTicks: 3, pillars: [pillar] });
    const z = explosions[0]?.point.z ?? 99;
    expect(z).toBeLessThan(5.25); // in front of the pillar's near face
    expect(z).toBeGreaterThan(3);
  });

  it('aimed at the pillar itself, it still comes down on the near side', async () => {
    const pillar = { center: new Vec2(0, 8), width: 1.5, depth: 1.5 };
    const { explosions } = await lob({ aim: new Vec2(0, 8.6), holdTicks: 3, pillars: [pillar] });
    expect(explosions[0]?.point.z).toBeLessThan(7.25);
  });

  it('aimed on top of a crate, it comes down on the near side, not through it', async () => {
    const crate = { center: new Vec2(0, 9), width: 1.5, depth: 1.5 };
    const { explosions } = await lob({ aim: new Vec2(0, 9), holdTicks: 3, crates: [crate] });
    expect(explosions[0]?.point.z).toBeLessThan(8.25); // the crate's near face
  });

  it('aimed too far, it lands at its 14 u maximum', async () => {
    const { explosions } = await lob({ aim: new Vec2(0, 40), holdTicks: 3 });
    const z = explosions[0]?.point.z ?? 0;
    expect(z).toBeGreaterThan(14);
    expect(z).toBeLessThan(18); // muzzle offset + roll
  });

  it('rolling into a tank sets it off at once, for full splash damage', async () => {
    // Lands at z = 8, rolls ~1.2 u (3.8 u/s slowing at 6 u/s²) into the tank: long before the 1 s fuse.
    const { explosions, hits } = await lob({
      aim: new Vec2(0, 8),
      holdTicks: 3,
      target: new Vec2(0, 9.6), // side-on, 1.6 wide: its near side at z = 8.8
    });
    expect(explosions).toHaveLength(1);
    expect(explosions[0]?.tick).toBeLessThan(59);
    expect(hits[0]).toMatchObject({ target: 2, splash: true });
    // Touching the hull: next to no falloff (measured to the nearest hull point).
    expect(hits[0]?.damage).toBeGreaterThan(16);
  });
});
