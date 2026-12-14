import { describe, expect, it } from 'vitest';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_AI, SENTRY_AI } from '../../../src/sim/defs/ai';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { EMP_LAUNCHER, SENTRY, SENTRY_DEPLOYER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { AiController } from '../../../src/sim/vehicles/controllers/AiController';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { SentryController } from '../../../src/sim/vehicles/controllers/SentryController';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Walker spike, deployables: the sentry turret (Brendan's picks).

const TICKS_PER_SECOND = 60;
/** How far behind a player tank at the origin facing +z the sentry goes: half the hull, the gap, its radius. */
const BEHIND = PLAYER_TANK.hull.length / 2 + 0.4 + SENTRY.hull.width / 2;

interface FieldOptions {
  readonly player?: (tick: number) => Partial<VehicleCommand>;
  /** Where an insurgent stands (none if left out), and who drives it (idle by default). */
  readonly enemyAt?: Vec2;
  readonly enemy?: Controller;
  readonly pillars?: readonly BoxDef[];
  readonly deployer?: WeaponDef;
}

interface Run {
  readonly simulation: Simulation;
  readonly deployed: SimEvents['SentryDeployed'][];
  readonly expired: SimEvents['VehicleExpired'][];
  readonly hits: SimEvents['Hit'][];
  readonly shots: SimEvents['ShotFired'][];
  readonly blocked: SimEvents['DeployBlocked'][];
  readonly run: (ticks: number) => void;
}

/** The player at the origin facing +z with a sentry deployer on `utility`, in an open walled field. */
async function field(options: FieldOptions = {}): Promise<Run> {
  const player = options.player ?? ((tick: number) => ({ fireUtility: tick === 0 }));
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
      pillars: options.pillars ?? [],
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          {
            ...PLAYER_TANK,
            loadout: { ...PLAYER_TANK.loadout, rear: options.deployer ?? SENTRY_DEPLOYER },
          },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({ ...IDLE_COMMAND, ...player(tick) })),
          },
        ),
      );
      if (options.enemyAt !== undefined) {
        sim.world.add(
          createVehicle(
            { ...INSURGENT_TANK, health: 1000 },
            {
              transform: { position: options.enemyAt, heading: Math.PI },
              faction: 'insurgent',
              controller: options.enemy ?? new ScriptedController(() => IDLE_COMMAND),
            },
          ),
        );
      }
    },
  });
  const deployed: SimEvents['SentryDeployed'][] = [];
  const expired: SimEvents['VehicleExpired'][] = [];
  const hits: SimEvents['Hit'][] = [];
  const shots: SimEvents['ShotFired'][] = [];
  const blocked: SimEvents['DeployBlocked'][] = [];
  simulation.events.on('DeployBlocked', (event) => blocked.push(event));
  simulation.events.on('SentryDeployed', (event) => deployed.push(event));
  simulation.events.on('VehicleExpired', (event) => expired.push(event));
  simulation.events.on('Hit', (event) => hits.push(event));
  simulation.events.on('ShotFired', (event) => shots.push(event));
  return {
    simulation,
    deployed,
    expired,
    hits,
    shots,
    blocked,
    run: (count) => {
      for (let i = 0; i < count; i++) {
        simulation.tick(new Map());
        simulation.events.flush();
      }
    },
  };
}

function sentries(simulation: Simulation): Vehicle[] {
  return simulation.world
    .ofType(Vehicle)
    .filter((vehicle) => vehicle.controller instanceof SentryController);
}

function onlySentry(simulation: Simulation): Vehicle {
  const [sentry, ...rest] = sentries(simulation);
  if (sentry === undefined || rest.length > 0) {
    throw new Error(`expected one sentry, found ${rest.length + (sentry === undefined ? 0 : 1)}`);
  }
  return sentry;
}

describe('Sentry turret', () => {
  it('drops a sentry on your side just behind the hull, facing where the turret faces', async () => {
    const run = await field();
    run.run(1);
    const sentry = onlySentry(run.simulation);
    expect(sentry.faction).toBe('player');
    expect(sentry.transform.position.x).toBeCloseTo(0, 6);
    expect(sentry.transform.position.z).toBeCloseTo(-BEHIND, 6);
    expect(sentry.turret.heading).toBeCloseTo(0, 6);
    expect(run.deployed).toHaveLength(1);
    expect(run.deployed[0]?.sentry).toBe(sentry.id);
    expect(run.deployed[0]?.weapon).toBe(SENTRY_DEPLOYER.name);
    run.simulation.dispose();
  });

  it('with something in the way, aborts: DeployBlocked once, nothing placed or spent', async () => {
    // Held for half a second against a pillar, let go, driven clear, pressed again.
    const run = await field({
      pillars: [{ center: new Vec2(0, -2.5), width: 2, depth: 1 }],
      player: (tick) => ({
        fireUtility: tick < 30 || tick === 120,
        throttle: tick >= 40 && tick < 100 ? 1 : 0,
      }),
    });
    run.run(100);
    expect(sentries(run.simulation)).toHaveLength(0);
    expect(run.blocked).toHaveLength(1);
    expect(run.blocked[0]?.weapon).toBe(SENTRY_DEPLOYER.name);
    run.run(21);
    expect(sentries(run.simulation)).toHaveLength(1);
    expect(run.blocked).toHaveLength(1);
    run.simulation.dispose();
  });

  it('does nothing while it unfolds (0.6 s), then fires', async () => {
    const run = await field({ enemyAt: new Vec2(8, -10) });
    run.run(1);
    const sentry = onlySentry(run.simulation);
    const heading = sentry.turret.heading;
    run.run(SENTRY_AI.setupSeconds * TICKS_PER_SECOND);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id)).toEqual([]);
    expect(sentry.turret.heading).toBe(heading);
    run.run(TICKS_PER_SECOND);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id).length).toBeGreaterThan(0);
    run.simulation.dispose();
  });

  it('shuts down after 20 s with VehicleExpired, not a Hit', async () => {
    const run = await field();
    run.run(1);
    const id = onlySentry(run.simulation).id;
    run.run(20 * TICKS_PER_SECOND - 2);
    expect(sentries(run.simulation)).toHaveLength(1);
    run.run(2);
    expect(sentries(run.simulation)).toHaveLength(0);
    expect(run.expired.map((event) => event.vehicle)).toEqual([id]);
    expect(run.hits.filter((hit) => hit.target === id)).toEqual([]);
    run.simulation.dispose();
  });

  it("can't be pushed: a tank driving into it stops against it", async () => {
    const run = await field({ player: (tick) => ({ fireUtility: tick === 0, throttle: -1 }) });
    run.run(1);
    const sentry = onlySentry(run.simulation);
    const placed = sentry.transform.position;
    run.run(2 * TICKS_PER_SECOND);
    expect(sentry.transform.position.distanceTo(placed)).toBeLessThan(1e-6);
    const tank = run.simulation.world
      .ofType(Vehicle)
      .find((vehicle) => vehicle.def.name === PLAYER_TANK.name);
    // Its rear stopped at the sentry, not through it.
    const rear = (tank?.transform.position.z ?? 0) - PLAYER_TANK.hull.length / 2;
    expect(rear).toBeGreaterThan(placed.z + SENTRY.hull.width / 2 - 0.05);
    run.simulation.dispose();
  });

  it('turns to an enemy it can see in range and shoots it', async () => {
    const run = await field({ enemyAt: new Vec2(8, -10) });
    run.run(2 * TICKS_PER_SECOND);
    const sentry = onlySentry(run.simulation);
    const fromSentry = run.hits.filter((hit) => hit.attacker === sentry.id);
    expect(fromSentry.length).toBeGreaterThan(0);
    expect(fromSentry.every((hit) => hit.weapon === 'Machine gun')).toBe(true);
    run.simulation.dispose();
  });

  it('holds fire at an enemy out of range', async () => {
    const run = await field({ enemyAt: new Vec2(0, -22) });
    run.run(2 * TICKS_PER_SECOND);
    const sentry = onlySentry(run.simulation);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id)).toEqual([]);
    run.simulation.dispose();
  });

  it('holds fire at an enemy behind cover', async () => {
    const run = await field({
      enemyAt: new Vec2(0, -12),
      pillars: [{ center: new Vec2(0, -7), width: 3, depth: 1 }],
    });
    run.run(2 * TICKS_PER_SECOND);
    const sentry = onlySentry(run.simulation);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id)).toEqual([]);
    run.simulation.dispose();
  });

  it('holds fire with its owner between it and the enemy', async () => {
    // Sentry behind the tank; the enemy straight ahead of it.
    const run = await field({ enemyAt: new Vec2(0, 10) });
    run.run(2 * TICKS_PER_SECOND);
    const sentry = onlySentry(run.simulation);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id)).toEqual([]);
    run.simulation.dispose();
  });

  it('draws fire: an enemy closer to it than to you shoots it', async () => {
    // Nearer the sentry (7.2 u) than the tank (8.5 u), with a clear line to both.
    const run = await field({
      enemyAt: new Vec2(6, -6),
      enemy: new AiController(INSURGENT_AI),
    });
    run.run(12 * TICKS_PER_SECOND);
    const sentryHits = run.hits.filter((hit) => hit.weapon === INSURGENT_TANK.loadout.main?.name);
    expect(sentryHits.length).toBeGreaterThan(0);
    expect(run.deployed[0]?.sentry).toBeDefined();
    expect(sentryHits[0]?.target).toBe(run.deployed[0]?.sentry);
    run.simulation.dispose();
  });

  it('holds 1 charge, back 60 s after it was used', async () => {
    // Pressed every other tick (the deployer is semi-automatic).
    const run = await field({ player: (tick) => ({ fireUtility: tick % 2 === 0 }) });
    run.run(1);
    run.run(30 * TICKS_PER_SECOND);
    expect(run.deployed).toHaveLength(1);
    run.run(30 * TICKS_PER_SECOND);
    expect(run.deployed).toHaveLength(2);
    run.simulation.dispose();
  });

  it('one each: placing another shuts the old one down', async () => {
    const quick: WeaponDef = {
      ...SENTRY_DEPLOYER,
      limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 2, rechargeSeconds: 60 }],
    };
    const run = await field({
      deployer: quick,
      // Drives clear of the first before placing the second.
      player: (tick) => ({ fireUtility: tick === 0 || tick === 70, throttle: tick < 60 ? 1 : 0 }),
    });
    run.run(71);
    const first = run.deployed[0]?.sentry;
    expect(run.deployed).toHaveLength(2);
    expect(run.expired.map((event) => event.vehicle)).toEqual([first]);
    expect(onlySentry(run.simulation).id).toBe(run.deployed[1]?.sentry);
    run.simulation.dispose();
  });

  it('an EMP knocks it out, even your own: it stops firing and its turret freezes', async () => {
    // Drop the sentry, turn the turret to face back past it, swap to the EMP and throw it there.
    const behind = new Vec2(0, -6);
    const run = await field({
      enemyAt: new Vec2(8, -10),
      player: (tick) => ({ fireUtility: tick === 0 || tick === 90, aimPoint: behind }),
    });
    run.run(1);
    const sentry = onlySentry(run.simulation);
    const player = run.simulation.world
      .ofType(Vehicle)
      .find((vehicle) => vehicle.def.name === PLAYER_TANK.name);
    player?.refit('rear', EMP_LAUNCHER);
    const bursts: SimEvents['EmpBurst'][] = [];
    run.simulation.events.on('EmpBurst', (event) => bursts.push(event));
    run.run(89 + 60);
    expect(bursts).toHaveLength(1);
    expect(bursts[0]?.struck).toContain(sentry.id);
    expect(sentry.disabled.active).toBe(true);
    const heading = sentry.turret.heading;
    const shotsBefore = run.shots.filter((shot) => shot.shooter === sentry.id).length;
    run.run(60);
    expect(run.shots.filter((shot) => shot.shooter === sentry.id)).toHaveLength(shotsBefore);
    expect(sentry.turret.heading).toBe(heading);
    // Your own tank is still spared.
    expect(player?.disabled.active).toBe(false);
    run.simulation.dispose();
  });
});
