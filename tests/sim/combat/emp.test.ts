import { describe, expect, it } from 'vitest';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { EMP_LAUNCHER, MINE_LAYER } from '../../../src/sim/defs/weapons';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { Mine } from '../../../src/sim/hazards/Mine';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Walker spike, deployables: the EMP launcher (Brendan's design).

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };
/** Ticks an EMP disables for (2.5 s). */
const DISABLED_TICKS = 150;

interface Enemy {
  readonly at: Vec2;
  readonly heading?: number;
  /** Holds its trigger the whole time. */
  readonly firing?: boolean;
  /** Where its turret aims on each tick (none: holds). */
  readonly aim?: (tick: number) => Vec2 | undefined;
}

interface Setup {
  /** Where the player aims (the EMP lands here, within 4–16 u of the rear deck). */
  readonly aim: Vec2;
  readonly enemies?: readonly Enemy[];
  readonly mines?: readonly Vec2[];
}

interface Run {
  readonly simulation: Simulation;
  readonly shots: { readonly tick: number; readonly shooter: number }[];
  readonly disabled: SimEvents['VehicleDisabled'][];
  readonly bursts: { readonly tick: number; readonly point: Vec2 }[];
  readonly detonations: number[];
  readonly turrets: Map<number, number[]>;
  readonly run: (ticks: number) => void;
}

async function field(setup: Setup): Promise<Run> {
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
          { ...PLAYER_TANK, loadout: { ...PLAYER_TANK.loadout, rear: EMP_LAUNCHER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim,
              fireUtility: tick === 0,
            })),
          },
        ),
      );
      for (const enemy of setup.enemies ?? []) {
        sim.world.add(
          createVehicle(TOUGH, {
            transform: { position: enemy.at, heading: enemy.heading ?? Math.PI },
            faction: 'insurgent',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: enemy.aim?.(tick),
              firePrimary: enemy.firing ?? false,
            })),
          }),
        );
      }
      for (const at of setup.mines ?? []) {
        const blast = {
          splash: MINE_LAYER.splash ?? { radius: 2.6, damage: 40 },
          weapon: 'Mine layer',
        };
        const def = MINE_LAYER.deploy?.mine ?? { armSeconds: 1, triggerRadius: 1.2 };
        sim.world.add(new Hazard(at, 1, new Mine(def, 'player', blast)));
      }
    },
  });
  const shots: { tick: number; shooter: number }[] = [];
  const disabled: SimEvents['VehicleDisabled'][] = [];
  const bursts: { tick: number; point: Vec2 }[] = [];
  const detonations: number[] = [];
  const turrets = new Map<number, number[]>();
  let tick = 0;
  simulation.events.on('ShotFired', ({ shooter }) => shots.push({ tick, shooter }));
  simulation.events.on('VehicleDisabled', (event) => disabled.push(event));
  simulation.events.on('EmpBurst', ({ point }) => bursts.push({ tick, point }));
  simulation.events.on('MineDetonated', () => detonations.push(tick));
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++, tick++) {
      simulation.tick(new Map());
      simulation.events.flush();
      for (const vehicle of simulation.world.ofType(Vehicle)) {
        const list = turrets.get(vehicle.id) ?? [];
        list.push(vehicle.turret.heading);
        turrets.set(vehicle.id, list);
      }
    }
  };
  return { simulation, shots, disabled, bursts, detonations, turrets, run };
}

describe('EMP launcher (real Rapier)', () => {
  it('lobbed from the rear deck to the aim point, it disables enemies within 5 u, not beyond', async () => {
    const { simulation, disabled, bursts, run } = await field({
      aim: new Vec2(0, 10),
      enemies: [{ at: new Vec2(0, 13) }, { at: new Vec2(12, 10) }],
    });
    run(90);
    expect(bursts).toHaveLength(1);
    expect(bursts[0]?.point.distanceTo(new Vec2(0, 10))).toBeLessThan(0.5);
    expect(disabled.map((event) => event.vehicle)).toEqual([2]);
    simulation.dispose();
  });

  it('never disables its own side, even caught in the burst', async () => {
    // At the 4 u minimum the burst is 2.5 u ahead of the tank's centre.
    const { simulation, disabled, bursts, run } = await field({ aim: new Vec2(0, 2) });
    run(90);
    expect(bursts).toHaveLength(1);
    expect(disabled).toEqual([]);
    simulation.dispose();
  });

  it("a disabled tank can't fire for 2.5 s, then fires again", async () => {
    const { simulation, shots, bursts, run } = await field({
      aim: new Vec2(0, 10),
      enemies: [{ at: new Vec2(0, 12), firing: true, aim: () => Vec2.ZERO }],
    });
    run(500);
    const burst = bursts[0]?.tick ?? 0;
    const enemy = shots.filter((shot) => shot.shooter === 2).map((shot) => shot.tick);
    expect(enemy.some((tick) => tick > burst && tick <= burst + DISABLED_TICKS)).toBe(false);
    expect(enemy.some((tick) => tick > burst + DISABLED_TICKS)).toBe(true);
    simulation.dispose();
  });

  it('its turret holds still while disabled, then turns again', async () => {
    // From tick 60 it wants to aim off to its right; the EMP lands before that.
    const { simulation, bursts, turrets, run } = await field({
      aim: new Vec2(0, 10),
      enemies: [
        { at: new Vec2(0, 12), aim: (tick) => (tick < 60 ? undefined : new Vec2(-20, 12)) },
      ],
    });
    run(300);
    const burst = bursts[0]?.tick ?? 0;
    expect(burst).toBeLessThan(60);
    const headings = turrets.get(2) ?? [];
    const during = headings.slice(burst + 2, burst + DISABLED_TICKS - 2);
    expect(Math.max(...during) - Math.min(...during)).toBeCloseTo(0, 9);
    const after = headings[burst + DISABLED_TICKS + 30] ?? 0;
    expect(Math.abs(after - (headings[burst + 2] ?? 0))).toBeGreaterThan(0.3);
    simulation.dispose();
  });

  it('mines in the burst are knocked out for 2.5 s, then work again', async () => {
    // The enemy sits beside the mine: it would go off when it arms at 1 s.
    const { simulation, bursts, detonations, run } = await field({
      aim: new Vec2(0, 8),
      enemies: [{ at: new Vec2(0, 9.8), heading: Math.PI / 2 }],
      mines: [new Vec2(0, 8)],
    });
    run(260);
    const burst = bursts[0]?.tick ?? 0;
    expect(burst).toBeLessThan(60);
    expect(detonations).toHaveLength(1);
    expect(detonations[0]).toBeGreaterThanOrEqual(burst + DISABLED_TICKS - 1);
    simulation.dispose();
  });
});
