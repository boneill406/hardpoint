import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { GAUSS_GUN } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, penetrators: the gauss gun's pierce against real Rapier.

const SIDE_ON = Math.PI / 2;

interface Target {
  readonly at: Vec2;
  /** Default side-on: the barrel points away across the shot line. */
  readonly heading?: number;
  readonly def?: VehicleDef;
}

interface Setup {
  readonly targets?: readonly Target[];
  readonly crates?: ArenaDef['crates'];
  readonly pillars?: ArenaDef['pillars'];
  /** Whether the trigger is held on `tick` (default: a single pull, held for 2 ticks). */
  readonly trigger?: (tick: number) => boolean;
}

interface Result {
  readonly firedAt: number[];
  readonly hits: SimEvents['Hit'][];
  readonly impacts: SimEvents['ProjectileImpact'][];
  readonly crates: number;
}

/** A gauss tank at the origin facing +z, shooting along x = 0; targets get ids 2, 3, … in order. */
async function shoot(setup: Setup, ticks = 60): Promise<Result> {
  const trigger = setup.trigger ?? ((tick: number) => tick < 2);
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Range',
      width: 60,
      depth: 60,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: setup.pillars ?? [],
      crates: setup.crates ?? [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: GAUSS_GUN } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: new Vec2(0, 25),
              firePrimary: trigger(tick),
            })),
          },
        ),
      );
      for (const target of setup.targets ?? []) {
        sim.world.add(
          createVehicle(target.def ?? INSURGENT_TANK, {
            transform: { position: target.at, heading: target.heading ?? SIDE_ON },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
    },
  });
  const result = { firedAt: [] as number[], hits: [], impacts: [], crates: 0 } as Result;
  let tick = 0;
  simulation.events.on('ShotFired', () => result.firedAt.push(tick));
  simulation.events.on('Hit', (hit) => result.hits.push(hit));
  simulation.events.on('ProjectileImpact', (impact) => result.impacts.push(impact));
  for (; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  const crates = simulation.world.ofType(Prop);
  simulation.dispose();
  return { ...result, crates: crates.length };
}

const crateAt = (z: number): ArenaDef['crates'][number] => ({
  center: new Vec2(0, z),
  width: 1.2,
  depth: 1.2,
});

describe('gauss gun pierce (real Rapier)', () => {
  it('goes through the first tank and hits the one behind at 60%', async () => {
    const { hits } = await shoot({ targets: [{ at: new Vec2(0, 8) }, { at: new Vec2(0, 14) }] });
    expect(hits.map((hit) => hit.target)).toEqual([2, 3]);
    const [first, second] = hits;
    expect(first?.face).toBe(second?.face);
    expect((second?.damage ?? 0) / (first?.damage ?? 1)).toBeCloseTo(0.6, 5);
  });

  it('pierces only one: a third tank in line is untouched', async () => {
    const { hits, impacts } = await shoot({
      targets: [{ at: new Vec2(0, 8) }, { at: new Vec2(0, 14) }, { at: new Vec2(0, 20) }],
    });
    expect(hits.map((hit) => hit.target)).toEqual([2, 3]);
    expect(impacts.map((impact) => impact.target)).toEqual([2, 3]);
  });

  it('a pillar stops it: nothing behind is hit', async () => {
    const pillar = { center: new Vec2(0, 6), width: 1.5, depth: 1.5 };
    const { hits } = await shoot({ pillars: [pillar], targets: [{ at: new Vec2(0, 12) }] });
    expect(hits).toEqual([]);
  });

  it('goes through a crate, leaving it standing, and hits the tank behind at 60%', async () => {
    const bare = await shoot({ targets: [{ at: new Vec2(0, 12) }] });
    const shielded = await shoot({ crates: [crateAt(6)], targets: [{ at: new Vec2(0, 12) }] });
    expect(shielded.crates).toBe(1);
    expect(shielded.hits.map((hit) => hit.target)).toEqual([3]); // the crate is entity 2
    expect((shielded.hits[0]?.damage ?? 0) / (bare.hits[0]?.damage ?? 1)).toBeCloseTo(0.6, 5);
  });

  it('a barrel hit counts as the tank: its hull is not hit too, and the slug carries on', async () => {
    // Facing the shooter: the barrel sticks out along the shot line, in front of the hull.
    const { hits } = await shoot({
      targets: [{ at: new Vec2(0, 8), heading: Math.PI }, { at: new Vec2(0, 14) }],
    });
    expect(hits.map((hit) => [hit.target, hit.face])).toEqual([
      [2, 'barrel'],
      [3, expect.any(String) as string],
    ]);
  });

  it('a tank it destroys is still pierced', async () => {
    const fragile: VehicleDef = { ...INSURGENT_TANK, health: 5 };
    const { hits } = await shoot({
      targets: [{ at: new Vec2(0, 8), def: fragile }, { at: new Vec2(0, 14) }],
    });
    expect(hits.map((hit) => [hit.target, hit.destroyed])).toEqual([
      [2, true],
      [3, false],
    ]);
  });

  it('fires once per pull, 4 rounds 0.35 s apart, then reloads for 2.5 s', async () => {
    // Pull for 2 ticks every 3 ticks: as fast as the gun allows.
    const { firedAt } = await shoot({ trigger: (tick) => tick % 3 !== 2 }, 300);
    expect(firedAt.slice(0, 5)).toEqual([0, 21, 42, 63, 213]);
  });
});
