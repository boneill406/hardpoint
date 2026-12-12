import { describe, expect, it } from 'vitest';
import { Prop } from '../../../src/sim/arena/Prop';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { BARRICADE_DEPLOYER, GRENADE_LAUNCHER, LIGHT_CANNON } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Walker spike, deployables: the barricade (Brendan's picks).

interface FieldOptions {
  readonly player?: (tick: number) => Partial<VehicleCommand>;
  readonly pillars?: readonly BoxDef[];
  readonly deployer?: WeaponDef;
  /** The main gun, if not the cannon. */
  readonly primary?: WeaponDef;
  /** An idle insurgent stands here, facing the player (none if left out). */
  readonly enemyAt?: Vec2;
}

interface Run {
  readonly simulation: Simulation;
  readonly deployed: SimEvents['BarricadeDeployed'][];
  readonly struck: SimEvents['BarricadeHit'][];
  readonly lowered: SimEvents['BarricadeLowered'][];
  readonly hits: SimEvents['Hit'][];
  readonly blocked: SimEvents['DeployBlocked'][];
  readonly run: (ticks: number) => void;
}

/** The player at the origin facing +z with a barricade deployer on `utility`, in an open walled field. */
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
            loadout: {
              ...PLAYER_TANK.loadout,
              ...(options.primary === undefined ? {} : { main: options.primary }),
              rear: options.deployer ?? BARRICADE_DEPLOYER,
            },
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
          createVehicle(INSURGENT_TANK, {
            transform: { position: options.enemyAt, heading: Math.PI },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
    },
  });
  const deployed: SimEvents['BarricadeDeployed'][] = [];
  const struck: SimEvents['BarricadeHit'][] = [];
  const lowered: SimEvents['BarricadeLowered'][] = [];
  const hits: SimEvents['Hit'][] = [];
  const blocked: SimEvents['DeployBlocked'][] = [];
  simulation.events.on('BarricadeDeployed', (event) => deployed.push(event));
  simulation.events.on('BarricadeHit', (event) => struck.push(event));
  simulation.events.on('BarricadeLowered', (event) => lowered.push(event));
  simulation.events.on('Hit', (event) => hits.push(event));
  simulation.events.on('DeployBlocked', (event) => blocked.push(event));
  return {
    simulation,
    deployed,
    struck,
    lowered,
    hits,
    blocked,
    run: (count) => {
      for (let i = 0; i < count; i++) {
        simulation.tick(new Map());
        simulation.events.flush();
      }
    },
  };
}

function barricades(simulation: Simulation): Prop[] {
  return simulation.world.ofType(Prop).filter((prop) => prop.kind === 'barricade');
}

function onlyBarricade(simulation: Simulation): Prop {
  const [barricade, ...rest] = barricades(simulation);
  if (barricade === undefined || rest.length > 0) {
    throw new Error(
      `expected one barricade, found ${rest.length + (barricade === undefined ? 0 : 1)}`,
    );
  }
  return barricade;
}

/** Where the grenade test aims once the barricade is up. */
let landing = new Vec2(0, 20);

/** A deployer that comes back after a tick, to place several in one test. */
const QUICK_DEPLOYER: WeaponDef = {
  ...BARRICADE_DEPLOYER,
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 1, rechargeSeconds: 1 / 60 }],
};

describe('Barricade', () => {
  it('stands up ahead of the tank, square to the turret, past its barrel, 3 u wide', async () => {
    const run = await field();
    run.run(1);
    const barricade = onlyBarricade(run.simulation);
    const { position, heading } = barricade.transform;
    expect(position.x).toBeCloseTo(0, 6);
    // Past the hull's front (1.2) and the cannon's muzzle, with the gap.
    expect(position.z).toBeGreaterThan(2);
    expect(position.z).toBeLessThan(3.5);
    expect(heading).toBeCloseTo(0, 6);
    expect(barricade.size).toEqual({ width: 3, depth: 0.5 });
    expect(barricade.health?.current).toBe(150);
    expect(barricade.owner).toBe(1);
    expect(run.deployed).toHaveLength(1);
    run.simulation.dispose();
  });

  it('follows the turret, not the hull: aimed east, it stands east of the tank', async () => {
    const run = await field({
      player: (tick) => ({ aimPoint: new Vec2(20, 0), fireUtility: tick === 60 }),
    });
    run.run(61);
    const { position, heading } = onlyBarricade(run.simulation).transform;
    expect(position.x).toBeGreaterThan(2);
    expect(Math.abs(position.z)).toBeLessThan(0.3);
    expect(heading).toBeCloseTo(Math.PI / 2, 1);
    run.simulation.dispose();
  });

  it('with something in the way, aborts: DeployBlocked once, nothing placed or spent', async () => {
    const run = await field({
      pillars: [{ center: new Vec2(1.8, 2.6), width: 1, depth: 1 }],
      player: (tick) => ({ fireUtility: tick < 30 }),
    });
    run.run(40);
    expect(barricades(run.simulation)).toHaveLength(0);
    expect(run.blocked).toHaveLength(1);
    expect(run.blocked[0]?.weapon).toBe(BARRICADE_DEPLOYER.name);
    run.simulation.dispose();
  });

  it('stops your own direct shots: the cannon takes its damage off the barricade, not the enemy', async () => {
    const run = await field({
      enemyAt: new Vec2(0, 10),
      player: (tick) => ({
        aimPoint: new Vec2(0, 10),
        fireUtility: tick === 0,
        firePrimary: tick === 30,
      }),
    });
    run.run(90);
    expect(run.hits).toHaveLength(0);
    expect(run.struck).toHaveLength(1);
    expect(run.struck[0]?.damage).toBe(LIGHT_CANNON.damage);
    expect(onlyBarricade(run.simulation).health?.current).toBe(150 - LIGHT_CANNON.damage);
    run.simulation.dispose();
  });

  it('blocks sight through it, and the nav grid closes under it', async () => {
    const run = await field();
    run.run(2);
    const { position } = onlyBarricade(run.simulation).transform;
    const queries = run.simulation.queries;
    expect(queries.lineOfSight(new Vec2(0, 1.5), new Vec2(0, 8))).toBe(false);
    expect(run.simulation.navGrid?.isOpenAt(position)).toBe(false);
    run.simulation.dispose();
  });

  it('worn to 0 it is removed and its cells reopen', async () => {
    const fragile: WeaponDef = {
      ...BARRICADE_DEPLOYER,
      barricade: { ...BARRICADE_DEPLOYER.barricade!, health: 5 },
    };
    const run = await field({
      deployer: fragile,
      player: (tick) => ({
        aimPoint: new Vec2(0, 10),
        fireUtility: tick === 0,
        firePrimary: tick === 30,
      }),
    });
    run.run(2);
    const { position } = onlyBarricade(run.simulation).transform;
    run.run(88);
    expect(run.struck.at(-1)?.destroyed).toBe(true);
    expect(run.struck.at(-1)?.healthLeft).toBe(0);
    expect(barricades(run.simulation)).toHaveLength(0);
    expect(run.simulation.navGrid?.isOpenAt(position)).toBe(true);
    run.simulation.dispose();
  });

  it('a grenade landing beyond it wears it down by splash, measured to its nearest point', async () => {
    // Backed off past the launcher's minimum range, the grenade clears the barricade
    // (crate height) and lands 1 u past its far face.
    const run = await field({
      primary: GRENADE_LAUNCHER,
      player: (tick) => ({
        aimPoint: tick >= 1 ? landing : new Vec2(0, 20),
        fireUtility: tick === 0,
        throttle: tick >= 5 && tick < 65 ? -1 : 0,
        firePrimary: tick === 100,
      }),
    });
    run.run(2);
    const barricade = onlyBarricade(run.simulation);
    landing = barricade.transform.position.add(new Vec2(0, barricade.size.depth / 2 + 1));
    run.run(160);
    expect(run.struck).toHaveLength(1);
    const { damage } = run.struck[0] ?? { damage: 0 };
    expect(damage).toBeGreaterThan(0);
    expect(damage).toBeLessThan(GRENADE_LAUNCHER.splash?.damage ?? 0);
    run.simulation.dispose();
  });

  it('one at a time: a new one takes the old down, even standing where it was', async () => {
    const run = await field({
      deployer: QUICK_DEPLOYER,
      player: (tick) => ({ fireUtility: tick === 0 || tick === 10 }),
    });
    run.run(11);
    const first = run.deployed[0]?.barricade;
    run.run(1);
    expect(run.deployed).toHaveLength(2);
    expect(run.blocked).toHaveLength(0);
    expect(run.lowered.map((event) => event.barricade)).toEqual([first]);
    expect(onlyBarricade(run.simulation).id).toBe(run.deployed[1]?.barricade);
    run.simulation.dispose();
  });
});
