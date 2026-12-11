import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { FLAME_PROJECTOR } from '../../../src/sim/defs/weapons';
import { FirePatch } from '../../../src/sim/hazards/FirePatch';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, flamers: the flame projector's lobbed stream and napalm patches, against real Rapier.

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };
const SIDE = INSURGENT_TANK.armor.side;
const NAPALM = FLAME_PROJECTOR.napalm;
if (NAPALM === undefined) {
  throw new Error('The flame projector throws napalm');
}
const PATCH = NAPALM.patch;

interface Setup {
  readonly weapon?: WeaponDef;
  /** Side-on targets (ids 2, 3, …). */
  readonly targets?: readonly Vec2[];
  readonly pillars?: ArenaDef['pillars'];
  readonly crates?: ArenaDef['crates'];
  /** Trigger held on this tick (default: always). */
  readonly trigger?: (tick: number) => boolean;
  /** Default straight ahead, 10 u out. */
  readonly aim?: (tick: number) => Vec2;
  /** Fire patches lit before the first tick, laid by `owner`. */
  readonly patches?: readonly { readonly at: Vec2; readonly owner: number }[];
}

interface Run {
  readonly simulation: Simulation;
  readonly shots: SimEvents['ShotFired'][];
  readonly hits: SimEvents['Hit'][];
  readonly turret: number[];
  /** Runs `ticks` more ticks. */
  readonly run: (ticks: number) => void;
}

/** A flame projector tank at the origin facing +z (id 1). */
async function projector(setup: Setup): Promise<Run> {
  const trigger = setup.trigger ?? (() => true);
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
          { ...CANNON_TANK, loadout: { main: setup.weapon ?? FLAME_PROJECTOR } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim?.(tick) ?? new Vec2(0, 10),
              firePrimary: trigger(tick),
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
      for (const { at, owner } of setup.patches ?? []) {
        sim.world.add(new Hazard(at, owner, new FirePatch(PATCH, FLAME_PROJECTOR.burn)));
      }
    },
  });
  const shots: SimEvents['ShotFired'][] = [];
  const hits: SimEvents['Hit'][] = [];
  const turret: number[] = [];
  simulation.events.on('ShotFired', (shot) => shots.push(shot));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  const run = (ticks: number): void => {
    for (let tick = 0; tick < ticks; tick++) {
      simulation.tick(new Map());
      simulation.events.flush();
      const shooter = simulation.world.get(1);
      turret.push(shooter instanceof Vehicle ? shooter.turret.heading : Number.NaN);
    }
  };
  return { simulation, shots, hits, turret, run };
}

const once = (tick: number): boolean => tick === 0;

function patchesOf(simulation: Simulation): Hazard[] {
  return simulation.world.ofType(Hazard);
}

function damageTo(hits: readonly SimEvents['Hit'][], target: number, weapon: string): number {
  return hits
    .filter((hit) => hit.target === target && hit.weapon === weapon)
    .reduce((sum, hit) => sum + hit.damage, 0);
}

describe('flame projector stream (real Rapier)', () => {
  it('one droplet comes down at the aim point and lights a patch there', async () => {
    const { simulation, shots, run } = await projector({ trigger: once });
    run(60);
    const [patch] = patchesOf(simulation);
    expect(patchesOf(simulation)).toHaveLength(1);
    // Scatter grows to 0.3 u at 15 u: at most ~0.2 u here.
    expect(patch?.transform.position.distanceTo(new Vec2(0, 10))).toBeLessThan(0.25);
    expect(patch?.owner).toBe(1);
    expect(shots).toHaveLength(1);
    simulation.dispose();
  });

  it('reaches 15 u at most and 4.5 u at least from the nozzle', async () => {
    for (const [aim, range] of [
      [new Vec2(0, 40), 15],
      [new Vec2(0, 2), 4.5],
    ] as const) {
      const { simulation, shots, run } = await projector({ trigger: once, aim: () => aim });
      run(80);
      const nozzle = shots[0]?.origin ?? Vec2.ZERO;
      const landed = patchesOf(simulation)[0]?.transform.position ?? Vec2.ZERO;
      expect(landed.distanceTo(nozzle)).toBeCloseTo(range, 0);
      simulation.dispose();
    }
  });

  it('arcs over a crate, but a pillar it can’t clear catches it at its face', async () => {
    const box = { center: new Vec2(0, 6), width: 1.5, depth: 1.5 };
    const overCrate = await projector({ trigger: once, crates: [box] });
    overCrate.run(60);
    expect(patchesOf(overCrate.simulation)[0]?.transform.position.z).toBeGreaterThan(9.5);
    overCrate.simulation.dispose();
    const atPillar = await projector({ trigger: once, pillars: [box] });
    atPillar.run(60);
    expect(patchesOf(atPillar.simulation)[0]?.transform.position.z).toBeLessThan(5.3);
    atPillar.simulation.dispose();
  });

  it('a droplet landing on a tank douses it for a tick at 22/s × side and sets it burning', async () => {
    // The target's hull is under the aim point.
    const { simulation, hits, run } = await projector({
      trigger: once,
      targets: [new Vec2(0, 10)],
    });
    run(60);
    const douse = hits.filter((hit) => hit.weapon === FLAME_PROJECTOR.name);
    expect(douse).toHaveLength(1);
    expect(douse[0]?.damage).toBeCloseTo(22 * TICK_SECONDS * SIDE, 6);
    expect(douse[0]?.continuous).toBe(true);
    expect(douse[0]?.burst).toBeDefined();
    simulation.dispose();
  });

  it('one hold is one burst: every droplet’s douse carries the burst on its ShotFired', async () => {
    const hold = (tick: number): boolean => tick < 30;
    const { simulation, shots, hits, run } = await projector({
      trigger: hold,
      targets: [new Vec2(0, 10)],
    });
    run(90);
    const bursts = new Set(shots.map((shot) => shot.burst));
    expect(bursts.size).toBe(1);
    const douse = hits.filter((hit) => hit.weapon === FLAME_PROJECTOR.name);
    expect(douse.length).toBeGreaterThan(20);
    expect(douse.every((hit) => bursts.has(hit.burst))).toBe(true);
    simulation.dispose();
  });

  it('fuel landing on its own patch keeps it alight instead of lighting another', async () => {
    const { simulation, run } = await projector({ trigger: (tick) => tick < 60 });
    run(120);
    expect(patchesOf(simulation)).toHaveLength(1);
    // The last droplet (fired on tick 59) landed ~0.5 s ago: almost its full time left.
    expect(patchesOf(simulation)[0]?.fire?.secondsLeft).toBeGreaterThan(PATCH.seconds - 1.2);
    simulation.dispose();
  });

  it('never keeps more than `maxPatches` alight: the oldest goes out first', async () => {
    const weapon: WeaponDef = { ...FLAME_PROJECTOR, napalm: { ...NAPALM, maxPatches: 3 } };
    // Sweep the aim sideways: droplets land clear of the last patch.
    const aim = (tick: number): Vec2 => new Vec2(-10 + tick * 0.4, 10);
    const { simulation, run } = await projector({ weapon, aim, trigger: (tick) => tick < 50 });
    const lit = new Set<number>();
    for (let tick = 0; tick < 80; tick++) {
      run(1);
      for (const patch of patchesOf(simulation)) {
        lit.add(patch.id);
      }
    }
    const left = patchesOf(simulation).map((patch) => patch.id);
    expect(lit.size).toBeGreaterThan(3);
    // The survivors are the last three lit.
    expect(left).toEqual([...lit].sort((a, b) => a - b).slice(-3));
    simulation.dispose();
  });

  it('runs hot after 2 s of fire', async () => {
    const { simulation, shots, run } = await projector({});
    run(180);
    expect(shots).toHaveLength(120);
    simulation.dispose();
  });

  it('the turret turns at half speed while it fires', async () => {
    const aim = (): Vec2 => new Vec2(20, 0);
    const idle = await projector({ aim, trigger: () => false });
    idle.run(21);
    const firing = await projector({ aim });
    firing.run(21);
    const turned = (turret: number[]): number => (turret[20] ?? 0) - (turret[0] ?? 0);
    expect(turned(firing.turret) / turned(idle.turret)).toBeCloseTo(0.5, 2);
    idle.simulation.dispose();
    firing.simulation.dispose();
  });
});

describe('napalm patches (real Rapier)', () => {
  it('a tank on a patch takes 12/s × side, credited to whoever lit it, and is set burning', async () => {
    const { simulation, hits, run } = await projector({
      trigger: () => false,
      targets: [new Vec2(0, 10)],
      patches: [{ at: new Vec2(0, 10), owner: 1 }],
    });
    run(60);
    expect(damageTo(hits, 2, 'Napalm')).toBeCloseTo(12 * SIDE, 4);
    expect(hits.every((hit) => hit.attacker === 1 && hit.burning === true)).toBe(true);
    const target = simulation.world.get(2);
    expect(target instanceof Vehicle && target.burning.active).toBe(true);
    simulation.dispose();
  });

  it('overlapping patches don’t stack', async () => {
    const { simulation, hits, run } = await projector({
      trigger: () => false,
      targets: [new Vec2(0, 10)],
      patches: [
        { at: new Vec2(0, 10), owner: 1 },
        { at: new Vec2(0.3, 10), owner: 1 },
        { at: new Vec2(-0.3, 10), owner: 1 },
      ],
    });
    run(60);
    expect(damageTo(hits, 2, 'Napalm')).toBeCloseTo(12 * SIDE, 4);
    simulation.dispose();
  });

  it('burns the tank that laid it too', async () => {
    const { simulation, hits, run } = await projector({
      trigger: () => false,
      patches: [{ at: new Vec2(0, 0.5), owner: 1 }],
    });
    run(30);
    expect(damageTo(hits, 1, 'Napalm')).toBeGreaterThan(0);
    simulation.dispose();
  });

  it('a tank off the patch takes nothing; once off it, only the afterburn', async () => {
    const { simulation, hits, run } = await projector({
      trigger: () => false,
      targets: [new Vec2(0, 10)],
      patches: [{ at: new Vec2(5, 10), owner: 1 }],
    });
    run(60);
    expect(hits).toEqual([]);
    simulation.dispose();
  });

  it('burns out after 2.5 s and is removed', async () => {
    const { simulation, run } = await projector({
      trigger: () => false,
      patches: [{ at: new Vec2(0, 10), owner: 1 }],
    });
    run(Math.round(PATCH.seconds / TICK_SECONDS) - 1);
    expect(patchesOf(simulation)).toHaveLength(1);
    run(2);
    expect(patchesOf(simulation)).toHaveLength(0);
    simulation.dispose();
  });

  it('appears in the snapshot with the seconds it has left', async () => {
    const { simulation, run } = await projector({
      trigger: () => false,
      patches: [{ at: new Vec2(0, 10), owner: 1 }],
    });
    run(60);
    const snapshot = simulation.snapshot().entities.find((entity) => 'effect' in entity);
    expect(snapshot).toMatchObject({ x: 0, z: 10 });
    const { effect } = snapshot as { effect: { left: number } };
    expect(effect.left).toBeCloseTo(PATCH.seconds - 1, 6);
    simulation.dispose();
  });

  it('AI paths bend round burning napalm when there is room', async () => {
    const wall = [-2, -1, 0, 1, 2].map((x) => ({ at: new Vec2(x, 10), owner: 1 }));
    const { simulation, run } = await projector({ trigger: () => false, patches: wall });
    run(1);
    const path = simulation.queries.findPath(new Vec2(0, 4), new Vec2(0, 16), 1) ?? [];
    expect(path.length).toBeGreaterThan(0);
    // Somewhere it swings wide of the fire's edge (±2.9 u), not straight through.
    expect(Math.max(...path.map((point) => Math.abs(point.x)))).toBeGreaterThan(2.9);
    simulation.dispose();
  });
});
