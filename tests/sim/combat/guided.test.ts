import { describe, expect, it } from 'vitest';
import { Projectile } from '../../../src/sim/combat/Projectile';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { HEAVY_ROCKET, MISSILE_POD } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// Weapons design §10, rockets: the guided heavy rocket.

const TURN = HEAVY_ROCKET.projectile.guidance?.turnRate ?? 0;
const noHit = (): undefined => undefined;

/** A rocket at the origin heading +z, owned by 1, stepped with no world. */
function rocket(def = HEAVY_ROCKET): Projectile {
  const projectile = new Projectile(Vec2.ZERO, 0, def, 1, { trigger: 'primary' });
  projectile.assignId(99);
  return projectile;
}

describe('guided rocket (Projectile)', () => {
  it('turns toward the aim point at no more than its turn rate', () => {
    const shot = rocket();
    shot.step(TICK_SECONDS, noHit, true, new Vec2(10, 0));
    expect(shot.transform.heading).toBeCloseTo(TURN * TICK_SECONDS, 9);
    for (let i = 0; i < 14; i++) {
      shot.step(TICK_SECONDS, noHit, true, new Vec2(10, 0));
    }
    expect(shot.transform.heading).toBeCloseTo(TURN * 15 * TICK_SECONDS, 9);
  });

  it('turns left too, and settles on the aim point without swinging past it', () => {
    const shot = rocket();
    const aim = new Vec2(-3, 20);
    for (let i = 0; i < 60; i++) {
      shot.step(TICK_SECONDS, noHit, true, aim);
    }
    const toAim = aim.sub(shot.transform.position).heading();
    expect(shot.transform.heading).toBeLessThan(0);
    expect(shot.transform.heading).toBeCloseTo(toAim, 3);
  });

  it('let go once, it flies straight for good, even if the trigger is held again', () => {
    const shot = rocket();
    shot.step(TICK_SECONDS, noHit, true, new Vec2(10, 0));
    const heading = shot.transform.heading;
    shot.step(TICK_SECONDS, noHit, false, new Vec2(10, 0));
    for (let i = 0; i < 10; i++) {
      shot.step(TICK_SECONDS, noHit, true, new Vec2(10, 0));
    }
    expect(shot.isGuided).toBe(false);
    expect(shot.transform.heading).toBe(heading);
  });

  it('with no aim point it holds its heading', () => {
    const shot = rocket();
    shot.step(TICK_SECONDS, noHit, true, undefined);
    expect(shot.transform.heading).toBe(0);
    expect(shot.isGuided).toBe(true);
  });

  it('an unguided rocket ignores the aim point', () => {
    const shot = rocket(MISSILE_POD);
    shot.step(TICK_SECONDS, noHit, true, new Vec2(10, 0));
    expect(shot.transform.heading).toBe(0);
  });
});

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };

interface Setup {
  readonly trigger: (tick: number) => boolean;
  readonly aim: Vec2;
  readonly targets: readonly Vec2[];
  /** Ticks after which the shooter is removed (destroyed). */
  readonly shooterGoneAt?: number;
}

async function fire(
  setup: Setup,
  ticks: number,
): Promise<{
  shots: SimEvents['ShotFired'][];
  hits: SimEvents['Hit'][];
}> {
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
      pillars: [],
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: HEAVY_ROCKET } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              aimPoint: setup.aim,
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
  simulation.events.on('ShotFired', (shot) => shots.push(shot));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  for (let tick = 0; tick < ticks; tick++) {
    if (tick === setup.shooterGoneAt) {
      simulation.world.remove(1);
    }
    simulation.tick(new Map());
    simulation.events.flush();
  }
  simulation.dispose();
  return { shots, hits };
}

describe('heavy rocket (real Rapier)', () => {
  // Fired straight up the range (the turret barely turns in one tick), aimed at a tank off to the right.
  const target = new Vec2(9, 14);
  const direct = (hits: readonly SimEvents['Hit'][]): SimEvents['Hit'][] =>
    hits.filter((hit) => hit.target === 2 && hit.splash !== true);

  it('held, it steers onto a tank off its line', async () => {
    const { hits } = await fire({ trigger: () => true, aim: target, targets: [target] }, 150);
    expect(direct(hits)).toHaveLength(1);
  });

  it('let go straight away, it flies on and misses', async () => {
    const { hits } = await fire(
      { trigger: (tick) => tick === 0, aim: target, targets: [target] },
      150,
    );
    expect(direct(hits)).toHaveLength(0);
  });

  it('flies straight once its shooter is gone', async () => {
    const { hits } = await fire(
      { trigger: () => true, aim: target, targets: [target], shooterGoneAt: 2 },
      150,
    );
    expect(direct(hits)).toHaveLength(0);
  });

  it('one rocket per pull: holding to steer never fires a second', async () => {
    const { shots } = await fire({ trigger: () => true, aim: new Vec2(0, 30), targets: [] }, 600);
    expect(shots).toHaveLength(1);
  });

  it('splash reaches a tank beside the blast, not one beyond its 3 u', async () => {
    const { hits } = await fire(
      {
        trigger: () => true,
        aim: new Vec2(0, 15),
        targets: [new Vec2(0, 15), new Vec2(3.5, 15), new Vec2(-5.5, 15)],
      },
      150,
    );
    expect(hits.some((hit) => hit.target === 3 && hit.splash === true)).toBe(true);
    expect(hits.some((hit) => hit.target === 4)).toBe(false);
  });
});
