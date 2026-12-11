import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { beamIntensity } from '../../../src/sim/combat/beam';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { TANK_ARMOR } from '../../../src/sim/defs/armor';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { LASER } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, energy: the laser charges, then fires a full-power beam
// while held, weakening with distance; it draws on the reactor.

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 10000 };
const BEAM = LASER.beam;
if (BEAM === undefined) {
  throw new Error('The laser is a beam');
}
/** Ticks of charge before the first shot (0.35 s). */
const CHARGE_TICKS = 21;

interface Target {
  readonly at: Vec2;
  /** Default side-on (heading π/2). */
  readonly heading?: number;
}

interface Setup {
  readonly targets: readonly Target[];
  readonly pillars?: ArenaDef['pillars'];
  readonly crates?: ArenaDef['crates'];
  readonly trigger?: (tick: number) => boolean;
}

interface Run {
  readonly shots: SimEvents['ShotFired'][];
  /** The tick each shot fired on. */
  readonly shotTicks: number[];
  readonly hits: SimEvents['Hit'][];
}

async function lase(setup: Setup, ticks: number): Promise<Run> {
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
          { ...CANNON_TANK, loadout: { main: LASER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: new Vec2(0, 20),
              firePrimary: setup.trigger?.(tick) ?? true,
            })),
          },
        ),
      );
      for (const { at, heading } of setup.targets) {
        sim.world.add(
          createVehicle(TOUGH, {
            transform: { position: at, heading: heading ?? Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
    },
  });
  const shots: SimEvents['ShotFired'][] = [];
  const shotTicks: number[] = [];
  const hits: SimEvents['Hit'][] = [];
  let tick = 0;
  simulation.events.on('ShotFired', (shot) => {
    shots.push(shot);
    shotTicks.push(tick);
  });
  simulation.events.on('Hit', (hit) => hits.push(hit));
  for (; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return { shots, shotTicks, hits };
}

/** One tick of the beam at full power, struck `multiplier`, `reach` u out. */
const tickAt = (multiplier: number, reach: number): number =>
  LASER.damage * TICK_SECONDS * multiplier * beamIntensity(BEAM, reach);

describe('laser (real Rapier)', () => {
  it('charges for 0.35 s, then fires every tick while held', async () => {
    const { shotTicks } = await lase({ targets: [] }, 40);
    expect(shotTicks[0]).toBe(CHARGE_TICKS - 1);
    expect(shotTicks).toHaveLength(40 - (CHARGE_TICKS - 1));
  });

  it('at full power from its first tick (no ramp), at the struck face', async () => {
    const { shots, hits } = await lase({ targets: [{ at: new Vec2(0, 6) }] }, 60);
    const reach = shots[0]?.reach ?? 0;
    expect(hits[0]?.face).toBe('side');
    expect(hits[0]?.continuous).toBe(true);
    expect(hits[0]?.damage).toBeCloseTo(tickAt(TANK_ARMOR.side, reach), 9);
    expect(hits.at(-1)?.damage).toBeCloseTo(tickAt(TANK_ARMOR.side, reach), 9);
  });

  it('a tank facing it, beside its barrel, takes the front multiplier', async () => {
    const { shots, hits } = await lase(
      { targets: [{ at: new Vec2(0.6, 6), heading: Math.PI }] },
      CHARGE_TICKS + 1,
    );
    expect(hits[0]?.face).toBe('front');
    expect(hits[0]?.damage).toBeCloseTo(tickAt(TANK_ARMOR.front, shots[0]?.reach ?? 0), 9);
  });

  it('weakens with distance: a far tank takes less a tick than a near one', async () => {
    const near = await lase({ targets: [{ at: new Vec2(0, 5) }] }, CHARGE_TICKS + 1);
    const far = await lase({ targets: [{ at: new Vec2(0, 25) }] }, CHARGE_TICKS + 1);
    const nearDamage = near.hits[0]?.damage ?? 0;
    const farDamage = far.hits[0]?.damage ?? 0;
    expect(farDamage).toBeLessThan(nearDamage * 0.6);
    expect(farDamage).toBeCloseTo(tickAt(TANK_ARMOR.side, far.shots[0]?.reach ?? 0), 9);
  });

  it('runs until it touches something: with nothing in the way, the far wall', async () => {
    const { shots } = await lase({ targets: [] }, CHARGE_TICKS + 1);
    const nozzle = shots[0]?.origin.z ?? 0;
    // The far wall's inner face is at z = 30.
    expect(shots[0]?.reach).toBeCloseTo(30 - nozzle, 1);
  });

  it('stops at the first tank: one behind it takes nothing', async () => {
    const { hits } = await lase({ targets: [{ at: new Vec2(0, 8) }, { at: new Vec2(0, 14) }] }, 40);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.target === 2)).toBe(true);
  });

  it('a pillar or crate stops it at its face, and reports how far it got', async () => {
    for (const cover of ['pillars', 'crates'] as const) {
      const { shots, hits } = await lase(
        {
          targets: [{ at: new Vec2(0, 14) }],
          [cover]: [{ center: new Vec2(0, 8), width: 2, depth: 2 }],
        },
        CHARGE_TICKS + 5,
      );
      expect(hits).toEqual([]);
      const nozzle = shots[0]?.origin.z ?? 0;
      expect(shots[0]?.reach).toBeCloseTo(7 - nozzle, 1);
    }
  });

  it('let go, it stops; the next pull charges again', async () => {
    const { shotTicks } = await lase({ targets: [], trigger: (tick) => tick !== 40 }, 70);
    expect(shotTicks).not.toContain(40);
    const after = shotTicks.filter((tick) => tick > 40);
    expect(after[0]).toBe(40 + CHARGE_TICKS);
  });

  it('one hold is one burst', async () => {
    const { shots } = await lase({ targets: [] }, 60);
    expect(new Set(shots.map((shot) => shot.burst)).size).toBe(1);
  });

  it('4 s of fire from a full reactor; locked, it waits for 30%, then charges again', async () => {
    const { shotTicks } = await lase({ targets: [] }, 500);
    const firstRun = shotTicks.filter((tick) => tick < 300);
    expect(firstRun).toHaveLength(240);
    const lastOfRun = firstRun.at(-1) ?? 0;
    const resumed = shotTicks.find((tick) => tick > lastOfRun + 1) ?? 0;
    // 0.5 s before it refills, 1.2 s to 30%, then 0.35 s of charge.
    expect(resumed - lastOfRun).toBeGreaterThanOrEqual(30 + 72 + CHARGE_TICKS - 2);
    expect(resumed - lastOfRun).toBeLessThanOrEqual(30 + 72 + CHARGE_TICKS + 2);
  });
});
