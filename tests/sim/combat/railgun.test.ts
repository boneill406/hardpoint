import { describe, expect, it } from 'vitest';
import { Prop } from '../../../src/sim/arena/Prop';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { RAILGUN } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, penetrators: the railgun (hitscan, pierces everything but hard cover).

/** Targets tough enough that no hit is capped by the health left, so damage ratios are exact. */
const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };

interface Setup {
  readonly targets?: readonly Vec2[];
  readonly crates?: ArenaDef['crates'];
  readonly pillars?: ArenaDef['pillars'];
  /** Arena size (u); big enough by default that nothing but the targets is in range. */
  readonly size?: number;
}

interface Result {
  readonly firedAt: number[];
  readonly hits: (SimEvents['Hit'] & { readonly tick: number })[];
  readonly beams: SimEvents['BeamFired'][];
  readonly crates: number;
}

/** A railgun tank at the origin facing +z, trigger held; side-on targets get ids 2, 3, … in order. */
async function fire(setup: Setup, ticks = 90): Promise<Result> {
  const size = setup.size ?? 200;
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Range',
      width: size,
      depth: size,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: setup.pillars ?? [],
      crates: setup.crates ?? [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: RAILGUN } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController(() => ({
              ...IDLE_COMMAND,
              aimPoint: new Vec2(0, 50),
              firePrimary: true,
            })),
          },
        ),
      );
      for (const at of setup.targets ?? []) {
        sim.world.add(
          createVehicle(TOUGH, {
            transform: { position: at, heading: Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
    },
  });
  const firedAt: number[] = [];
  const hits: Result['hits'][number][] = [];
  const beams: SimEvents['BeamFired'][] = [];
  let tick = 0;
  simulation.events.on('ShotFired', () => firedAt.push(tick));
  simulation.events.on('Hit', (hit) => hits.push({ ...hit, tick }));
  simulation.events.on('BeamFired', (beam) => beams.push(beam));
  for (; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  const crates = simulation.world.ofType(Prop).length;
  simulation.dispose();
  return { firedAt, hits, beams, crates };
}

describe('railgun (real Rapier)', () => {
  it('fires by itself once charged, and every tank in the line is hit in that same tick', async () => {
    const { firedAt, hits } = await fire({
      targets: [new Vec2(0, 8), new Vec2(0, 14), new Vec2(0, 20)],
    });
    expect(firedAt).toEqual([72]);
    expect(hits.map((hit) => [hit.target, hit.tick])).toEqual([
      [2, 72],
      [3, 72],
      [4, 72],
    ]);
  });

  it('loses 30% through each tank: 70, 49, 34.3 (× the same face)', async () => {
    const { hits } = await fire({ targets: [new Vec2(0, 8), new Vec2(0, 14), new Vec2(0, 20)] });
    const [first, second, third] = hits.map((hit) => hit.damage);
    expect((second ?? 0) / (first ?? 1)).toBeCloseTo(0.7, 9);
    expect((third ?? 0) / (first ?? 1)).toBeCloseTo(0.49, 9);
  });

  it('a pillar stops it: the beam ends at the pillar and nothing behind is hit', async () => {
    const pillar = { center: new Vec2(0, 10), width: 1.5, depth: 1.5 };
    const { hits, beams } = await fire({ pillars: [pillar], targets: [new Vec2(0, 16)] });
    expect(hits).toEqual([]);
    expect(beams).toHaveLength(1);
    const [beam] = beams;
    // The shot's circle stops against the pillar's near face (z = 9.25).
    expect(beam?.to.z).toBeCloseTo(9.25 - RAILGUN.projectile.radius, 2);
    expect(beam?.to.x).toBeCloseTo(0, 6);
  });

  it('goes through crates, leaving them standing', async () => {
    const crate = { center: new Vec2(0, 6), width: 1.2, depth: 1.2 };
    const { hits, crates } = await fire({ crates: [crate], targets: [new Vec2(0, 12)] });
    expect(crates).toBe(1);
    expect(hits.map((hit) => hit.target)).toEqual([3]); // the crate is entity 2
  });

  it('with nothing in the way, the beam runs its full 60 u from the muzzle', async () => {
    const { beams } = await fire({});
    const [beam] = beams;
    expect(beam?.from.distanceTo(beam.to)).toBeCloseTo(60, 6);
  });
});
