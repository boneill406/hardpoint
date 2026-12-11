import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Projectile } from '../../../src/sim/combat/Projectile';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { SWARM_LAUNCHER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, rockets: the swarm launcher paints, then its rockets home.

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };

describe('homing rocket (Projectile)', () => {
  const noHit = (): undefined => undefined;
  const make = (target?: number): Projectile => {
    const rocket = new Projectile(Vec2.ZERO, 0, SWARM_LAUNCHER, 1, {
      trigger: 'primary',
      ...(target === undefined ? {} : { target }),
    });
    rocket.assignId(99);
    return rocket;
  };

  it('coasts straight until its motor lights, then turns harder and harder, up to 5 rad/s', () => {
    const rocket = make(2);
    const { ignition = 0, homing } = SWARM_LAUNCHER.projectile;
    const ignitionTicks = Math.round(ignition / TICK_SECONDS);
    const rampTicks = Math.round((homing?.rampSeconds ?? 0) / TICK_SECONDS);
    const turnOneTick = (): number => {
      const before = rocket.transform.heading;
      rocket.step(TICK_SECONDS, noHit, false, new Vec2(10, 0));
      return rocket.transform.heading - before;
    };
    for (let i = 0; i < ignitionTicks; i++) {
      expect(rocket.steersBy).toBeUndefined();
      turnOneTick();
    }
    expect(rocket.transform.heading).toBe(0);
    expect(rocket.steersBy).toBe('target');
    // Just lit: barely turning; half way up the ramp: about half rate; then full rate.
    expect(turnOneTick()).toBeCloseTo(0, 6);
    for (let i = 1; i < rampTicks / 2; i++) turnOneTick();
    expect(turnOneTick()).toBeCloseTo(2.5 * TICK_SECONDS, 3);
    for (let i = 0; i < rampTicks; i++) turnOneTick();
    expect(turnOneTick()).toBeCloseTo(5 * TICK_SECONDS, 9);
  });

  it('without a target it never steers', () => {
    const rocket = make();
    for (let i = 0; i < 20; i++) {
      rocket.step(TICK_SECONDS, noHit, false, new Vec2(10, 0));
    }
    expect(rocket.steersBy).toBeUndefined();
    expect(rocket.transform.heading).toBe(0);
  });
});

interface Setup {
  readonly trigger: (tick: number) => boolean;
  readonly aim?: (tick: number) => Vec2;
  readonly targets: readonly Vec2[];
  readonly pillars?: ArenaDef['pillars'];
}

interface Run {
  readonly shots: SimEvents['ShotFired'][];
  readonly hits: SimEvents['Hit'][];
  /** Painted target ids after each tick. */
  readonly painted: number[][];
  /** Targets of the rockets launched, in order (undefined: unguided). */
  readonly launched: (number | undefined)[];
}

/** A swarm launcher tank at the origin facing +z (id 1); side-on targets 2, 3, …. */
async function swarm(setup: Setup, ticks: number): Promise<Run> {
  const simulation = new Simulation({
    seed: 1,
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
          { ...CANNON_TANK, loadout: { main: SWARM_LAUNCHER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim?.(tick) ?? new Vec2(0, 20),
              firePrimary: setup.trigger(tick),
            })),
          },
        ),
      );
      for (const at of setup.targets) {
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
  const shots: SimEvents['ShotFired'][] = [];
  const hits: SimEvents['Hit'][] = [];
  const painted: number[][] = [];
  const launched: (number | undefined)[] = [];
  const known = new Set<number>();
  simulation.events.on('ShotFired', (shot) => shots.push(shot));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  for (let tick = 0; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
    const shooter = simulation.world.get(1);
    painted.push(
      shooter instanceof Vehicle ? [...(shooter.mounts[0]?.painter?.targets ?? [])] : [],
    );
    for (const rocket of simulation.world.ofType(Projectile)) {
      if (!known.has(rocket.id)) {
        known.add(rocket.id);
        launched.push(rocket.target);
      }
    }
  }
  simulation.dispose();
  return { shots, hits, painted, launched };
}

const directHits = (hits: readonly SimEvents['Hit'][], target: number): number =>
  hits.filter((hit) => hit.target === target && hit.splash !== true).length;

describe('swarm launcher (real Rapier)', () => {
  it('nothing painted: one salvo of 6, unguided', async () => {
    const run = await swarm({ trigger: (tick) => tick < 30, targets: [] }, 100);
    expect(run.shots).toHaveLength(6);
    expect(run.launched.every((target) => target === undefined)).toBe(true);
  });

  it('one tank painted: the whole rack of 18 at it, and most hit', async () => {
    const release = 60;
    const run = await swarm(
      { trigger: (tick) => tick < release, targets: [new Vec2(0, 18)] },
      release + 120,
    );
    expect(run.painted[release - 1]).toEqual([2]);
    expect(run.shots).toHaveLength(18);
    expect(run.launched.every((target) => target === 2)).toBe(true);
    expect(directHits(run.hits, 2)).toBeGreaterThanOrEqual(15);
  });

  it('two tanks painted: the rack shared rocket by rocket, 9 each, and both are hit', async () => {
    // Sweep the aim across both (left, then right), then release.
    const aim = (tick: number): Vec2 => (tick < 40 ? new Vec2(-6, 18) : new Vec2(6, 18));
    const run = await swarm(
      { trigger: (tick) => tick < 90, aim, targets: [new Vec2(-6, 18), new Vec2(6, 18)] },
      220,
    );
    expect(run.painted[89]).toEqual([2, 3]);
    expect(run.launched).toEqual(Array.from({ length: 18 }, (_, i) => (i % 2 === 0 ? 2 : 3)));
    expect(directHits(run.hits, 2)).toBeGreaterThan(6);
    expect(directHits(run.hits, 3)).toBeGreaterThan(6);
  });

  it('paints at most 3: four tanks in the cone, and the three painted get 6 each', async () => {
    const targets = [new Vec2(-0.6, 12), new Vec2(0.6, 16), new Vec2(-0.6, 20), new Vec2(0.6, 24)];
    const run = await swarm({ trigger: (tick) => tick < 60, targets }, 160);
    const marked = run.painted[59] ?? [];
    expect(marked).toHaveLength(3);
    expect(run.shots).toHaveLength(18);
    for (const target of marked) {
      expect(run.launched.filter((at) => at === target)).toHaveLength(6);
    }
  });

  it('a tank behind a pillar or off the aim line is not painted; the group flies unguided', async () => {
    const run = await swarm(
      {
        trigger: (tick) => tick < 60,
        targets: [new Vec2(0, 18), new Vec2(12, 10)],
        pillars: [{ center: new Vec2(0, 12), width: 2, depth: 2 }],
      },
      70,
    );
    expect(run.painted[59]).toEqual([]);
    expect(run.launched.every((target) => target === undefined)).toBe(true);
  });
});
