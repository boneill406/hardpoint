import { describe, expect, it } from 'vitest';
import { LOB_AIM } from '../../src/input/bindings';
import { LobAim } from '../../src/input/LobAim';
import { Simulation } from '../../src/sim/core/Simulation';
import { Vec2 } from '../../src/sim/core/Vec2';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import { GRENADE_LAUNCHER } from '../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';
import { CANNON_TANK } from '../sim/vehicles/testVehicles';

const DT = 1 / 60;

describe('lobbing at a moving tank', () => {
  it('a grenade fired with the look only roughly on a tank driving across lands on it', async () => {
    const aim = new LobAim(LOB_AIM);
    let fire = false;
    let point = Vec2.ZERO;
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
            { ...CANNON_TANK, loadout: { main: GRENADE_LAUNCHER } },
            {
              transform: { position: Vec2.ZERO, heading: 0 },
              faction: 'player',
              controller: new ScriptedController(() => ({
                ...IDLE_COMMAND,
                aimPoint: point,
                firePrimary: fire,
              })),
            },
          ),
        );
        sim.world.add(
          createVehicle(CANNON_TANK, {
            transform: { position: new Vec2(-8, 11), heading: Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => ({ ...IDLE_COMMAND, throttle: 1 })),
          }),
        );
      },
    });
    const [you, them] = simulation.world.ofType(Vehicle);
    if (you === undefined || them === undefined) {
      throw new Error('two tanks');
    }
    for (let tick = 0; tick < 150; tick++) {
      const offset = them.transform.position.sub(you.turretPivot()).heading();
      const aimed = aim.update(
        {
          heading: offset + 0.1, // pointed about 6° off it
          from: you.turretPivot(),
          turretHeading: you.turret.heading,
          byHand: new Vec2(0, 8),
          weapons: [{ slot: 'primary', arc: GRENADE_LAUNCHER.projectile.arc }],
          held: { primary: tick === 80, secondary: false, utility: false },
          targets: [
            { id: them.id, position: them.transform.position, velocity: them.linearVelocity },
          ],
        },
        DT,
      );
      point = aimed?.point ?? point;
      fire = aimed?.fire.primary ?? false;
      simulation.tick(new Map());
    }
    expect(them.linearVelocity.length()).toBeGreaterThan(3);
    expect(them.health.current).toBeLessThan(them.health.max);
  });
});
