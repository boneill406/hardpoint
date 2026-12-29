import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import type { SimDebugAction } from '../../../src/sim/core/SimDebugAction';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TestBench } from '../../../src/sim/debug/TestBench';
import { LIGHT, RIFLE_SQUAD } from '../../../src/sim/defs/enemies';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { SLICE_WAVES } from '../../../src/sim/defs/waves';
import { AUTOCANNON, HEAVY_CANNON } from '../../../src/sim/defs/weapons';
import { WaveSurvivalMode } from '../../../src/sim/modes/WaveSurvivalMode';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { PlayerController } from '../../../src/sim/vehicles/controllers/PlayerController';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { placeEnemy } from '../../../src/sim/modes/placeEnemy';

const START = { position: new Vec2(0, -12), heading: 0 };
const CRATE = new Vec2(6, 4);

const FIELD: ArenaDef = {
  name: 'Field',
  width: 40,
  depth: 40,
  wall: { thickness: 1, height: 2 },
  playerStart: START,
  gates: [{ name: 'north', position: new Vec2(0, 20), heading: Math.PI }],
  pillars: [{ center: new Vec2(-6, 4), width: 2, depth: 2 }],
  crates: [{ center: CRATE, width: 2, depth: 2 }],
};

async function sandbox(playerAt = START): Promise<Simulation> {
  return new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: FIELD,
    populate: (sim) => {
      sim.world.add(
        createVehicle(PLAYER_TANK, {
          transform: playerAt,
          faction: 'player',
          controller: new PlayerController(1),
        }),
      );
    },
    bench: new TestBench({ gates: SLICE_WAVES }),
  });
}

function run(simulation: Simulation, ticks: number, actions: SimDebugAction[] = []): void {
  for (let i = 0; i < ticks; i++) {
    simulation.tick(new Map(), i === 0 ? actions : []);
  }
}

function player(simulation: Simulation): Vehicle {
  const found = simulation.world
    .ofType(Vehicle)
    .find((vehicle) => vehicle.controller instanceof PlayerController);
  if (found === undefined) throw new Error('no player');
  return found;
}

function enemies(simulation: Simulation): Vehicle[] {
  return simulation.world.ofType(Vehicle).filter((vehicle) => vehicle.faction !== 'player');
}

function crates(simulation: Simulation): Prop[] {
  return simulation.world.ofType(Prop).filter((prop) => prop.kind === 'crate');
}

/** Puts a light tank down at `position`, as a test's own setup. */
function lightTankAt(simulation: Simulation, position: Vec2): Vehicle {
  const [tank] = placeEnemy(LIGHT, { position, heading: 0 });
  if (tank === undefined) throw new Error('no tank');
  return simulation.world.add(tank);
}

describe('TestBench: the playtest panel', () => {
  it('invincible holds your tank at 1 health until turned off', async () => {
    const simulation = await sandbox();
    run(simulation, 1, [{ kind: 'invincible', on: true }]);
    const tank = player(simulation);
    tank.health.damage(500);
    expect(tank.health.current).toBe(1);
    run(simulation, 1, [{ kind: 'invincible', on: false }]);
    tank.health.damage(500);
    expect(tank.health.depleted).toBe(true);
    simulation.dispose();
  });

  it('refill brings your tank back to full health', async () => {
    const simulation = await sandbox();
    const tank = player(simulation);
    tank.health.damage(70);
    run(simulation, 1, [{ kind: 'refill' }]);
    expect(tank.health.current).toBe(PLAYER_TANK.health);
    simulation.dispose();
  });

  it('a tank spawned on a crate is put in open ground beside it, facing you', async () => {
    const simulation = await sandbox();
    run(simulation, 1, [{ kind: 'spawn', enemy: LIGHT, at: CRATE, facing: START.position }]);
    const [tank] = enemies(simulation);
    if (tank === undefined) throw new Error('no tank spawned');
    const { position, heading } = tank.transform;
    expect(position.distanceTo(CRATE)).toBeGreaterThan(1.5);
    expect(position.distanceTo(CRATE)).toBeLessThan(5);
    const toYou = START.position.sub(position).heading();
    expect(Math.abs(heading - toYou)).toBeLessThan(0.05);
    simulation.dispose();
  });

  it('a squad spawned at a point comes as its whole squad', async () => {
    const simulation = await sandbox();
    run(simulation, 1, [
      { kind: 'spawn', enemy: RIFLE_SQUAD, at: new Vec2(0, 8), facing: START.position },
    ]);
    expect(enemies(simulation)).toHaveLength(1 + (RIFLE_SQUAD.followers?.length ?? 0));
    simulation.dispose();
  });

  it('a gate spawn warns its gate, then comes out of it a warning later', async () => {
    const simulation = await sandbox();
    const warnings: string[] = [];
    simulation.events.on('GateWarning', ({ gate }) => warnings.push(gate));
    run(simulation, 1, [{ kind: 'spawnAtGate', enemy: LIGHT }]);
    simulation.events.flush();
    expect(warnings).toEqual(['north']);
    expect(enemies(simulation)).toHaveLength(0);
    run(simulation, 61);
    const [tank] = enemies(simulation);
    expect(tank?.transform.position.distanceTo(new Vec2(0, 20))).toBeLessThan(3);
    simulation.dispose();
  });

  it('kill all destroys every enemy, with an explosion and a wreck, and spares you', async () => {
    const simulation = await sandbox();
    lightTankAt(simulation, new Vec2(0, 8));
    const kills: number[] = [];
    simulation.events.on('Hit', ({ destroyed, target }) => {
      if (destroyed) kills.push(target);
    });
    run(simulation, 1, [{ kind: 'killEnemies' }]);
    simulation.events.flush();
    expect(enemies(simulation)).toHaveLength(0);
    expect(kills).toHaveLength(1);
    expect(simulation.world.ofType(Prop).some((prop) => prop.kind === 'wreck')).toBe(true);
    expect(player(simulation).health.current).toBe(PLAYER_TANK.health);
    simulation.dispose();
  });

  it('reset cover stands a lost crate back up; an enemy in its spot dies and leaves no wreck', async () => {
    const simulation = await sandbox();
    const [crate] = crates(simulation);
    if (crate === undefined) throw new Error('no crate');
    simulation.world.remove(crate.id);
    run(simulation, 1);
    lightTankAt(simulation, CRATE);
    run(simulation, 1, [{ kind: 'resetCover' }]);
    expect(enemies(simulation)).toHaveLength(0);
    expect(simulation.world.ofType(Prop).filter((prop) => prop.kind === 'wreck')).toHaveLength(0);
    const [back] = crates(simulation);
    expect(back?.transform.position.distanceTo(CRATE)).toBeLessThan(1e-6);
    expect(simulation.navGrid?.isOpenAt(CRATE)).toBe(false);
    simulation.dispose();
  });

  it('reset cover clears wrecks, leaves standing cover alone, and skips a spot you are in', async () => {
    const simulation = await sandbox({ position: CRATE, heading: 0 });
    const [crate] = crates(simulation);
    if (crate === undefined) throw new Error('no crate');
    simulation.world.remove(crate.id);
    lightTankAt(simulation, new Vec2(0, 8));
    run(simulation, 1, [{ kind: 'killEnemies' }]);
    const pillars = simulation.world.ofType(Prop).filter((prop) => prop.kind === 'pillar');
    run(simulation, 2, [{ kind: 'resetCover' }]);
    expect(simulation.world.ofType(Prop).filter((prop) => prop.kind === 'wreck')).toHaveLength(0);
    expect(crates(simulation)).toHaveLength(0);
    const after = simulation.world.ofType(Prop).filter((prop) => prop.kind === 'pillar');
    expect(after.map((prop) => prop.id)).toEqual(pillars.map((prop) => prop.id));
    expect(player(simulation).health.current).toBe(PLAYER_TANK.health);
    simulation.dispose();
  });
});

describe('TestBench: holding and skipping waves', () => {
  async function waveRun(): Promise<{ simulation: Simulation; waves: WaveSurvivalMode }> {
    const waves = new WaveSurvivalMode({ ...SLICE_WAVES, player: PLAYER_TANK }, { playerId: 1 });
    const simulation = new Simulation({
      seed: 3,
      physics: await RapierPhysicsWorld.create(),
      arena: SLICE_ARENA,
      mode: waves,
      bench: new TestBench({ gates: SLICE_WAVES, waves }),
    });
    return { simulation, waves };
  }

  it('held, the banner never ends and nothing comes in; released, the wave goes on', async () => {
    const { simulation, waves } = await waveRun();
    run(simulation, 1, [{ kind: 'holdWaves', on: true }]);
    run(simulation, 600);
    expect(waves.status.phase).toBe('banner');
    expect(enemies(simulation)).toHaveLength(0);
    run(simulation, 1, [{ kind: 'holdWaves', on: false }]);
    run(simulation, 600);
    expect(waves.status.phase).toBe('fighting');
    expect(enemies(simulation).length).toBeGreaterThan(0);
    simulation.dispose();
  });

  it('skip clears the wave in progress: its enemies destroyed, then the breather', async () => {
    const { simulation, waves } = await waveRun();
    run(simulation, 600);
    expect(enemies(simulation).length).toBeGreaterThan(0);
    const cleared: number[] = [];
    simulation.events.on('WaveCleared', ({ wave }) => cleared.push(wave));
    run(simulation, 1, [{ kind: 'skipWave' }]);
    simulation.events.flush();
    expect(cleared).toEqual([1]);
    expect(enemies(simulation)).toHaveLength(0);
    expect(waves.status.phase).toBe('cleared');
    run(simulation, 1, [{ kind: 'skipWave' }]);
    expect(waves.status.phase).toBe('breather');
    run(simulation, 1, [{ kind: 'skipWave' }]);
    expect(waves.status).toMatchObject({ phase: 'banner', wave: 2 });
    simulation.dispose();
  });
});

describe('TestBench: refits in a run', () => {
  it("hands a refit of a player's tank to the run's keeper, which fits what it returns", async () => {
    const asked: string[] = [];
    const simulation = new Simulation({
      seed: 3,
      physics: await RapierPhysicsWorld.create(),
      arena: SLICE_ARENA,
      populate: (sim) =>
        sim.world.add(
          createVehicle(PLAYER_TANK, {
            transform: START,
            faction: 'player',
            controller: new PlayerController(1),
          }),
        ),
      bench: new TestBench({
        gates: SLICE_WAVES,
        loadouts: {
          fitting: (_vehicle, hardpoint, weapon) => {
            asked.push(`${hardpoint}:${weapon.name}`);
            return AUTOCANNON;
          },
          drive: () => undefined,
        },
      }),
    });
    const tank = player(simulation);
    run(simulation, 1, [
      { kind: 'refit', vehicle: tank.id, hardpoint: 'main', weapon: HEAVY_CANNON },
    ]);
    expect(asked).toEqual([`main:${HEAVY_CANNON.name}`]);
    expect(tank.mounts.find((m) => m.hardpoint.id === 'main')?.weapon.def).toBe(AUTOCANNON);
    simulation.dispose();
  });
});
