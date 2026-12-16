import { describe, expect, it } from 'vitest';
import { FULL_SIZE_INSURGENT } from '../vehicles/testVehicles';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Projectile } from '../../../src/sim/combat/Projectile';
import { closestPointOnHull, splashDamage } from '../../../src/sim/combat/splash';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { MISSILE_POD } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Walker spike: missile splash. Falloff to the nearest point of each hull,
// blocked by cover, never the shooter, never twice for a direct hit.

describe('splash math', () => {
  const tank = { length: 2, width: 1 };
  const facingZ = { position: new Vec2(10, 0), heading: 0 };

  it('measures to the nearest point of a box hull, in its own frame', () => {
    const beside = closestPointOnHull(tank, facingZ, new Vec2(13, 0));
    expect(beside.x).toBeCloseTo(10.5, 9);
    expect(beside.z).toBeCloseTo(0, 9);
    expect(closestPointOnHull(tank, facingZ, new Vec2(10, -4)).z).toBeCloseTo(-1, 9);
    const sideways = { ...facingZ, heading: Math.PI / 2 };
    expect(closestPointOnHull(tank, sideways, new Vec2(13, 0)).x).toBeCloseTo(11, 9);
  });

  it('measures to the rim of a circle hull, and a point inside is its own nearest point', () => {
    const round = { length: 2, width: 2, shape: 'circle' as const };
    const nearest = closestPointOnHull(round, facingZ, new Vec2(10, 5));
    expect(nearest.x).toBeCloseTo(10, 9);
    expect(nearest.z).toBeCloseTo(1, 9);
    expect(closestPointOnHull(round, facingZ, new Vec2(10.5, 0))).toEqual(new Vec2(10.5, 0));
  });

  it('falls off in a straight line from full at the blast to nothing at the radius', () => {
    const splash = { radius: 2, damage: 10 };
    expect(splashDamage(splash, 0)).toBe(10);
    expect(splashDamage(splash, 1)).toBe(5);
    expect(splashDamage(splash, 2)).toBe(0);
    expect(splashDamage(splash, 3)).toBe(0);
  });
});

/** Constant 10 u/s for 0.5 s: goes off at (0, 5) unless it hits something first. Radius 3, 10 damage. */
const ROCKET: WeaponDef = {
  ...MISSILE_POD,
  projectile: { speed: 10, radius: 0.08, lifetime: 0.5, look: 'missile' },
  splash: { radius: 3, damage: 10 },
};

function room(extra: Partial<ArenaDef> = {}): ArenaDef {
  return {
    name: 'Range',
    width: 60,
    depth: 60,
    wall: { thickness: 1, height: 2 },
    playerStart: { position: Vec2.ZERO, heading: 0 },
    gates: [],
    pillars: [],
    crates: [],
    ...extra,
  };
}

interface Blast {
  readonly hits: SimEvents['Hit'][];
  readonly explosions: SimEvents['Explosion'][];
}

/** The shooter (id 1) at (0, -3) facing +z, a rocket from (0, 0) along +z, insurgents at `targets`. */
async function launch(targets: Vec2[], arena = room()): Promise<Blast> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena,
    populate: (sim) => {
      sim.world.add(
        createVehicle(PLAYER_TANK, {
          transform: { position: new Vec2(0, -3), heading: 0 },
          faction: 'player',
          controller: new ScriptedController(() => IDLE_COMMAND),
        }),
      );
      for (const position of targets) {
        sim.world.add(
          createVehicle(FULL_SIZE_INSURGENT, {
            transform: { position, heading: 0 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
      sim.world.add(new Projectile(Vec2.ZERO, 0, ROCKET, 1));
    },
  });
  const hits: Blast['hits'] = [];
  const explosions: Blast['explosions'] = [];
  simulation.events.on('Hit', (hit) => hits.push(hit));
  simulation.events.on('Explosion', (explosion) => explosions.push(explosion));
  for (let i = 0; i < 60; i++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return { hits, explosions };
}

describe('missile splash (real Rapier)', () => {
  it('goes off at the end of its flight and splashes a tank in range by distance to its hull', async () => {
    // Blast at (0, 5); the tank's hull (1.6 wide) is nearest at x = 1.7: 10 × (1 − 1.7/3).
    const { hits, explosions } = await launch([new Vec2(2.5, 5)]);
    expect(explosions).toHaveLength(1);
    expect(explosions[0]?.point.z).toBeCloseTo(5, 6);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ target: 2, attacker: 1, face: 'side', splash: true });
    expect(hits[0]?.damage).toBeCloseTo(10 * (1 - 1.7 / 3), 6);
  });

  it('a tank between the blast and another tank does not shield it', async () => {
    // The near tank's hull lies across the line from the blast to the far tank's center.
    const { hits } = await launch([new Vec2(1.6, 5), new Vec2(3.3, 5)]);
    expect(hits.map((hit) => hit.target).sort()).toEqual([2, 3]);
  });

  it('cover between the blast and a tank blocks the splash', async () => {
    const pillar = { center: new Vec2(1.3, 5), width: 0.3, depth: 3 };
    const { hits, explosions } = await launch([new Vec2(2.5, 5)], room({ pillars: [pillar] }));
    expect(explosions).toHaveLength(1);
    expect(hits).toEqual([]);
  });

  it('a direct hit deals its own damage only; a tank alongside still takes splash', async () => {
    // The rocket strikes the first tank's rear face at z ≈ 2.8; the second sits 2 u to its side.
    const { hits } = await launch([new Vec2(0, 4), new Vec2(2.2, 4)]);
    const direct = hits.filter((hit) => hit.target === 2);
    expect(direct).toHaveLength(1);
    expect(direct[0]?.splash).toBeUndefined();
    expect(hits.filter((hit) => hit.target === 3 && hit.splash === true)).toHaveLength(1);
    // One shot: the same projectile id on both, so accuracy counts it once.
    expect(new Set(hits.map((hit) => hit.projectile)).size).toBe(1);
  });

  it('never splashes the shooter', async () => {
    const shortRocket = await launch([]);
    expect(shortRocket.hits).toEqual([]);
  });
});
