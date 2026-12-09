import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK } from '../../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { seconds } from '../physics/overlap';
import { CANNON_TANK, TEST_CANNON } from '../vehicles/testVehicles';

// Weapons design §10, heavy cannon: a direct hit shoves the target along the shot.

const ROOM: ArenaDef = {
  name: 'Range',
  width: 60,
  depth: 60,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: Vec2.ZERO, heading: 0 },
  gates: [],
  pillars: [],
  crates: [],
};

/** The test cannon (50 damage: an insurgent survives one front hit) with the given knockback. */
function cannonWith(knockback: WeaponDef['knockback']): WeaponDef {
  return knockback === undefined ? TEST_CANNON : { ...TEST_CANNON, knockback };
}

/** Fires one shell at an idle insurgent at (0, 8) facing the shooter; returns where the target ends up. */
async function targetAfterOneHit(weapon: WeaponDef): Promise<Vec2> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: ROOM,
    populate: (sim) => {
      sim.world.add(
        createVehicle(
          { ...CANNON_TANK, loadout: { main: weapon } },
          {
            transform: { position: new Vec2(0.4, 0), heading: 0 },
            faction: 'player',
            // One shot: the trigger is held for the first tick only.
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              firePrimary: tick === 0,
            })),
          },
        ),
      );
      sim.world.add(
        createVehicle(INSURGENT_TANK, {
          transform: { position: new Vec2(0, 8), heading: Math.PI },
          faction: 'insurgent',
          controller: new ScriptedController(() => IDLE_COMMAND),
        }),
      );
    },
  });
  for (let i = 0; i < seconds(1.2); i++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
  const [, target] = simulation.world.ofType(Vehicle);
  if (target === undefined) throw new Error('target destroyed');
  const position = target.transform.position;
  simulation.dispose();
  return position;
}

describe('knockback (real Rapier)', () => {
  it('a hit without knockback leaves the target where it was', async () => {
    const position = await targetAfterOneHit(cannonWith(undefined));
    expect(position.z).toBeCloseTo(8, 3);
  });

  it('a knockback hit slides the target along the shot, then it stops', async () => {
    // 90 / mass 20 = 4.5 u/s, fading over 0.3 s: about 4.5 × 0.3 / 2 ≈ 0.68 u.
    const position = await targetAfterOneHit(cannonWith({ impulse: 90, seconds: 0.3 }));
    expect(position.z - 8).toBeGreaterThan(0.5);
    expect(position.z - 8).toBeLessThan(0.8);
    expect(Math.abs(position.x)).toBeLessThan(0.05);
  });
});
