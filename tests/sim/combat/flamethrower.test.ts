import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { degToRad } from '../../../src/sim/core/angles';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { FLAME_PROJECTOR, FLAMETHROWER } from '../../../src/sim/defs/weapons';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, flamers: the flamethrower's cone, burn and fuel against real Rapier.

/** Tough enough that no tick is capped by the health left. */
const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };
const SIDE = INSURGENT_TANK.armor.side;

interface Setup {
  readonly targets?: readonly Vec2[];
  readonly target?: VehicleDef;
  readonly crates?: ArenaDef['crates'];
  readonly pillars?: ArenaDef['pillars'];
  /** Trigger held on this tick (default: always). */
  readonly trigger?: (tick: number) => boolean;
  /** Default the flamethrower. */
  readonly weapon?: WeaponDef;
  /** Where the shooter aims (default straight ahead). */
  readonly aim?: (tick: number) => Vec2;
}

interface Result {
  readonly shots: SimEvents['ShotFired'][];
  readonly hits: SimEvents['Hit'][];
  /** The shooter's turret heading after each tick. */
  readonly turret: number[];
}

/** A flamethrower tank at the origin facing +z; side-on targets (ids 2, 3, …) in order. */
async function burn(setup: Setup, ticks: number): Promise<Result> {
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
          { ...CANNON_TANK, loadout: { main: setup.weapon ?? FLAMETHROWER } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim?.(tick) ?? new Vec2(0, 20),
              firePrimary: trigger(tick),
            })),
          },
        ),
      );
      for (const at of setup.targets ?? []) {
        sim.world.add(
          createVehicle(setup.target ?? TOUGH, {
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
  const turret: number[] = [];
  simulation.events.on('ShotFired', (shot) => shots.push(shot));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  for (let tick = 0; tick < ticks; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
    const shooter = simulation.world.get(1);
    turret.push(shooter instanceof Vehicle ? shooter.turret.heading : Number.NaN);
  }
  simulation.dispose();
  return { shots, hits, turret };
}

function flameDamage(hits: readonly SimEvents['Hit'][], target: number): number {
  return hits
    .filter((hit) => hit.target === target && hit.burning !== true)
    .reduce((sum, hit) => sum + hit.damage, 0);
}

/** A target at `distance` u from the nozzle (1.65 u ahead of the tank's centre), `degrees` off the line of fire. */
function at(distance: number, degrees: number, hullHalfWidth: number): Vec2 {
  const nozzle = new Vec2(0, 1.65);
  // Centre so that the near side of the hull is `distance` away along the bearing.
  return nozzle.add(Vec2.fromHeading(degToRad(degrees)).scale(distance + hullHalfWidth));
}

describe('flamethrower (real Rapier)', () => {
  it('a tank in the cone takes 30/s at the side multiplier', async () => {
    const { hits } = await burn({ targets: [new Vec2(0, 5)] }, 60);
    expect(flameDamage(hits, 2)).toBeCloseTo(30 * SIDE, 6);
    expect(hits.every((hit) => hit.continuous === true)).toBe(true);
  });

  it('out of range or outside the 25° cone, nothing', async () => {
    const half = INSURGENT_TANK.hull.width / 2;
    const far = await burn({ targets: [at(6.4, 0, half)] }, 30);
    expect(far.hits).toEqual([]);
    const wide = await burn({ targets: [new Vec2(4, 3.2)] }, 30); // ~45° off the line
    expect(wide.hits).toEqual([]);
  });

  it('a pillar or a crate between blocks the flame', async () => {
    const pillar = await burn(
      { pillars: [{ center: new Vec2(0, 3), width: 1, depth: 0.6 }], targets: [new Vec2(0, 6)] },
      30,
    );
    expect(pillar.hits).toEqual([]);
    const crate = await burn(
      { crates: [{ center: new Vec2(0, 3), width: 1, depth: 0.6 }], targets: [new Vec2(0, 6)] },
      30,
    );
    expect(crate.hits).toEqual([]);
  });

  it('a tank in front does not shield one behind (as for splash)', async () => {
    const { hits } = await burn({ targets: [new Vec2(0, 4), new Vec2(0, 6.5)] }, 30);
    expect(flameDamage(hits, 2)).toBeGreaterThan(0);
    expect(flameDamage(hits, 3)).toBeGreaterThan(0);
  });

  it('after the flame stops, the target burns 1.5 s at 8/s (side), credited to the shooter', async () => {
    const { hits } = await burn({ targets: [new Vec2(0, 5)], trigger: (tick) => tick < 30 }, 200);
    const afterburn = hits.filter((hit) => hit.burning === true);
    expect(afterburn.every((hit) => hit.attacker === 1)).toBe(true);
    const total = afterburn.reduce((sum, hit) => sum + hit.damage, 0);
    expect(total).toBeCloseTo(12 * SIDE, 6);
  });

  it('an afterburn kill counts as the shooter’s', async () => {
    const fragile: VehicleDef = { ...INSURGENT_TANK, health: 16 };
    // 0.5 s of flame (15) leaves it on 1: the afterburn finishes it.
    const { hits } = await burn(
      { targets: [new Vec2(0, 5)], target: fragile, trigger: (tick) => tick < 30 },
      200,
    );
    const kill = hits.find((hit) => hit.destroyed);
    expect(kill).toMatchObject({ attacker: 1, burning: true });
  });

  it('runs out of fuel after 3 s of fire, and one hold is one burst', async () => {
    // Held throughout: 180 ticks of fire, then dry until it has refuelled to 30% (1.75 s).
    const { shots } = await burn({}, 280);
    expect(shots).toHaveLength(180);
    expect(new Set(shots.map((shot) => shot.burst)).size).toBe(1);
  });

  it('a new pull is a new burst', async () => {
    const { shots } = await burn({ trigger: (tick) => tick < 10 || (tick >= 20 && tick < 30) }, 40);
    expect(new Set(shots.map((shot) => shot.burst)).size).toBe(2);
  });

  it('reports how far the flame gets: its full range in the open', async () => {
    const { shots } = await burn({}, 2);
    expect(shots[0]?.reach).toBeCloseTo(6, 6);
  });

  it('a pillar or crate in the line of fire cuts the reach short at its face; a tank does not', async () => {
    const pillar = await burn({ pillars: [{ center: new Vec2(0, 5), width: 1, depth: 1 }] }, 2);
    const [shot] = pillar.shots;
    // The thin cast stops against the face at z = 4.5.
    expect((shot?.origin.z ?? 0) + (shot?.reach ?? 0)).toBeCloseTo(4.5 - 0.02, 2);
    const crate = await burn({ crates: [{ center: new Vec2(0, 4), width: 1, depth: 1 }] }, 2);
    expect((crate.shots[0]?.origin.z ?? 0) + (crate.shots[0]?.reach ?? 0)).toBeCloseTo(3.48, 2);
    const tank = await burn({ targets: [new Vec2(0, 4.5)] }, 2);
    expect(tank.shots[0]?.reach).toBeCloseTo(6, 6);
  });
});

describe('flame projector (real Rapier)', () => {
  it('reaches a tank 10 u out on the line of fire, at 22/s × side', async () => {
    const { hits } = await burn({ weapon: FLAME_PROJECTOR, targets: [new Vec2(0, 11.5)] }, 60);
    expect(flameDamage(hits, 2)).toBeCloseTo(22 * SIDE, 6);
  });

  it('misses a tank just off the line that the flamethrower’s wider cone hits', async () => {
    // Side-on, its inner end 0.8 u right of the line of fire, 3.5–5.5 u out: ~9–13° off
    // the line (inside the thrower's 12.5° half-angle, outside the projector's 6°).
    const target = new Vec2(2, 7);
    const thrower = await burn({ targets: [target] }, 10);
    expect(flameDamage(thrower.hits, 2)).toBeGreaterThan(0);
    const projector = await burn({ weapon: FLAME_PROJECTOR, targets: [target] }, 10);
    expect(projector.hits).toEqual([]);
  });

  it('runs hot after 4 s of fire', async () => {
    const { shots } = await burn({ weapon: FLAME_PROJECTOR }, 300);
    expect(shots).toHaveLength(240);
  });

  it('the turret turns at half speed while it fires', async () => {
    // Aim swings to the right at tick 0; compare how far the turret turns in 20 ticks.
    const aim = (): Vec2 => new Vec2(20, 0);
    const idle = await burn({ weapon: FLAME_PROJECTOR, aim, trigger: () => false }, 21);
    const firing = await burn({ weapon: FLAME_PROJECTOR, aim }, 21);
    const turned = (turret: number[]): number => (turret[20] ?? 0) - (turret[0] ?? 0);
    expect(turned(firing.turret) / turned(idle.turret)).toBeCloseTo(0.5, 2);
  });
});
