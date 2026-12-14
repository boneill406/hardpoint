import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { MORTAR } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../vehicles/testVehicles';

// P6b: the pad aim line draws `lobPreview`, so it must land where the shot does.

const TICK = 1 / 60;
const arc = MORTAR.projectile.arc;
if (arc === undefined) {
  throw new Error('the mortar is lobbed');
}
/** The mortar without its random scatter, so a real shell lands exactly where previewed. */
const STEADY_MORTAR = {
  ...MORTAR,
  projectile: { ...MORTAR.projectile, arc: { ...arc, scatterAtMax: undefined } },
};

async function range(aim: Vec2, pillars: ArenaDef['pillars'] = []): Promise<Simulation> {
  return new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Range',
      width: 80,
      depth: 80,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars,
      crates: [],
    },
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: STEADY_MORTAR } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController(() => ({
              ...IDLE_COMMAND,
              aimPoint: aim,
              firePrimary: true,
            })),
          },
        ),
      );
    },
  });
}

/** The previewed landing now, then where the first shell actually came down. */
async function previewThenFire(
  aim: Vec2,
  pillars: ArenaDef['pillars'] = [],
): Promise<{ previewed: Vec2; landed: Vec2 }> {
  const simulation = await range(aim, pillars);
  const tank = simulation.world.ofType(Vehicle)[0];
  const mount = tank?.mounts[0];
  if (tank === undefined || mount === undefined) {
    throw new Error('no mortar tank');
  }
  simulation.tick(new Map());
  const preview = simulation.lobPreview(tank, mount, aim);
  if (preview === undefined) {
    throw new Error('the mortar should preview');
  }
  let landed: Vec2 | undefined;
  simulation.events.on('Explosion', ({ point }) => {
    landed ??= point;
  });
  for (let tick = 0; tick < Math.round(4 / TICK) && landed === undefined; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  if (landed === undefined) {
    throw new Error('the shell never landed');
  }
  return { previewed: preview.landing, landed };
}

describe('lobPreview', () => {
  it('lands where a real shell lands, in the open', async () => {
    const { previewed, landed } = await previewThenFire(new Vec2(0, 16));
    expect(previewed.distanceTo(landed)).toBeLessThan(0.05);
    expect(previewed.z).toBeCloseTo(16, 1);
  });

  it('comes down at the near face of cover it cannot clear, like the shell', async () => {
    // Aimed into the pillar: it can't land inside, so it comes down against its near face (z 15).
    const pillar = { center: new Vec2(0, 16), width: 2, depth: 2 };
    const { previewed, landed } = await previewThenFire(new Vec2(0, 16), [pillar]);
    expect(previewed.z).toBeLessThan(15);
    expect(previewed.z).toBeGreaterThan(13);
    expect(previewed.distanceTo(landed)).toBeLessThan(0.05);
  });

  it('is undefined for a weapon that is not lobbed', async () => {
    const simulation = await range(new Vec2(0, 10));
    const tank = simulation.world.ofType(Vehicle)[0];
    const cannonTank = createVehicle(CANNON_TANK, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    const cannon = cannonTank.mounts[0];
    expect(tank).toBeDefined();
    expect(
      cannon === undefined ? 'none' : simulation.lobPreview(cannonTank, cannon, undefined),
    ).toBeUndefined();
  });
});
