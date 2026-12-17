import { describe, expect, it } from 'vitest';
import { Simulation } from '../../../src/sim/core/Simulation';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { WALKER } from '../../../src/sim/defs/vehicles';
import {
  CONTACT_PREDICTION_DISTANCE,
  RapierPhysicsWorld,
} from '../../../src/sim/physics/RapierPhysicsWorld';
import { MAX_VEHICLE_SPEED } from '../../../src/sim/vehicles/VehicleDef';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';

function wholeTicks(seconds: number): boolean {
  const ticks = seconds / TICK_SECONDS;
  return Math.abs(ticks - Math.round(ticks)) < 1e-9;
}

// Walker spike: the def's invariants, and that it walks in a real (Rapier) world.
describe('Walker def', () => {
  const { locomotion } = WALKER;
  if (locomotion.kind !== 'legged') {
    throw new Error('the walker is expected to be legged');
  }

  it('has a round hull and stays under the speed cap and contact distance', () => {
    expect(WALKER.hull.shape).toBe('circle');
    expect(locomotion.topSpeed).toBeLessThanOrEqual(MAX_VEHICLE_SPEED);
    expect(locomotion.topSpeed * TICK_SECONDS).toBeLessThan(CONTACT_PREDICTION_DISTANCE);
  });

  it('times everything in whole 60 Hz ticks', () => {
    for (const seconds of [
      locomotion.accelTime,
      locomotion.stopTime,
      locomotion.turnAccelTime,
      WALKER.turret.spinUpTime,
    ]) {
      expect(wholeTicks(seconds)).toBe(true);
    }
  });

  it('builds with both arms and a utility fitted: heavy MG, missile pod, mines', () => {
    const walker = createVehicle(WALKER, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    expect(walker.mounts.map((mount) => mount.weapon.def.name)).toEqual([
      'Heavy machine gun',
      'Missile pod',
      'Mine layer',
    ]);
  });

  it('strafes sideways in the physics world while facing ahead, then its hips turn to follow', async () => {
    const strafeRight: VehicleCommand = { ...IDLE_COMMAND, move: new Vec2(1, 0) };
    let walker: Vehicle | undefined;
    const simulation = new Simulation({
      seed: 1,
      physics: await RapierPhysicsWorld.create(),
      populate: (sim) => {
        walker = createVehicle(WALKER, {
          transform: { position: Vec2.ZERO, heading: 0 },
          faction: 'player',
          controller: new ScriptedController(() => strafeRight),
        });
        sim.world.add(walker);
      },
    });
    if (walker === undefined) {
      throw new Error('test setup: no walker');
    }

    for (let i = 0; i < 7; i++) {
      simulation.tick(new Map());
    }
    // Already moving right, barely turned yet: a strafe, not a tank's pivot-then-drive.
    expect(walker.transform.position.x).toBeGreaterThan(0);
    expect(Math.abs(walker.transform.heading)).toBeLessThan(0.3);

    for (let i = 0; i < 120; i++) {
      simulation.tick(new Map());
    }
    expect(walker.transform.position.z).toBeCloseTo(0, 1);
    expect(walker.transform.heading).toBeCloseTo(Math.PI / 2, 1);
  });
});
