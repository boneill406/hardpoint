import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';

const DT = 1 / 60;

// Loading, stepping and the sim ↔ Rapier conventions. Collision behavior is
// tested through the Simulation in collision.test.ts.
describe('RapierPhysicsWorld', () => {
  it('loads the WASM module and creates a world', async () => {
    const world = await RapierPhysicsWorld.create();
    expect(world).toBeInstanceOf(RapierPhysicsWorld);
    world.dispose();
  });

  it('creates independent worlds after the module has loaded once', async () => {
    const [a, b] = await Promise.all([RapierPhysicsWorld.create(), RapierPhysicsWorld.create()]);
    expect(a).not.toBe(b);
    a.dispose();
    b.dispose();
  });

  it('steps an empty world at the fixed 60 Hz timestep', async () => {
    const world = await RapierPhysicsWorld.create();
    expect(() => {
      for (let tick = 0; tick < 60; tick++) {
        world.step(DT);
      }
    }).not.toThrow();
    world.dispose();
  });

  describe('sim conventions (heading 0 = +z, positive = clockwise)', () => {
    const TANK = { length: 2.4, width: 1.6, mass: 30 };

    it('reads back the position and heading a body was created with', async () => {
      const world = await RapierPhysicsWorld.create();
      const handle = world.addVehicleBody({
        ...TANK,
        transform: { position: new Vec2(3, -4), heading: 1 },
      });
      const { transform } = world.readBody(handle);
      expect(transform.position.x).toBeCloseTo(3, 5);
      expect(transform.position.z).toBeCloseTo(-4, 5);
      expect(transform.heading).toBeCloseTo(1, 5);
      world.dispose();
    });

    it('moves a body along its velocity: +z velocity increases z', async () => {
      const world = await RapierPhysicsWorld.create();
      const handle = world.addVehicleBody({
        ...TANK,
        transform: { position: Vec2.ZERO, heading: 0 },
      });
      for (let tick = 0; tick < 60; tick++) {
        world.setVelocity(handle, new Vec2(0, 5), 0);
        world.step(DT);
      }
      expect(world.readBody(handle).transform.position.z).toBeCloseTo(5, 3);
      world.dispose();
    });

    it('positive angular velocity turns clockwise (heading increases) and reads back positive', async () => {
      const world = await RapierPhysicsWorld.create();
      const handle = world.addVehicleBody({
        ...TANK,
        transform: { position: Vec2.ZERO, heading: 0 },
      });
      for (let tick = 0; tick < 30; tick++) {
        world.setVelocity(handle, Vec2.ZERO, 1);
        world.step(DT);
      }
      const state = world.readBody(handle);
      expect(state.transform.heading).toBeCloseTo(0.5, 3);
      expect(state.angularVelocity).toBeCloseTo(1, 3);
      world.dispose();
    });

    it('a removed static box no longer blocks', async () => {
      const world = await RapierPhysicsWorld.create();
      const wall = world.addStaticBox({ center: new Vec2(0, 3), width: 4, depth: 1, heading: 0 });
      world.removeBody(wall);
      const handle = world.addVehicleBody({
        ...TANK,
        transform: { position: Vec2.ZERO, heading: 0 },
      });
      for (let tick = 0; tick < 60; tick++) {
        world.setVelocity(handle, new Vec2(0, 6), 0);
        world.step(DT);
      }
      expect(world.readBody(handle).transform.position.z).toBeGreaterThan(5);
      world.dispose();
    });

    it('reading a removed body throws instead of returning garbage', async () => {
      const world = await RapierPhysicsWorld.create();
      const handle = world.addVehicleBody({
        ...TANK,
        transform: { position: Vec2.ZERO, heading: 0 },
      });
      world.removeBody(handle);
      expect(() => world.readBody(handle)).toThrow('No physics body');
      world.dispose();
    });
  });

  describe('castCircle', () => {
    it('the circle’s radius counts: passing 0.05 u beside a box, r 0.04 misses and r 0.07 hits', async () => {
      const world = await RapierPhysicsWorld.create();
      world.addStaticBox({ center: new Vec2(0, 5), width: 2, depth: 2, heading: 0 });
      world.step(DT);
      const from = new Vec2(1.05, 0);
      const to = new Vec2(1.05, 10);
      expect(world.castCircle(from, to, 0.04)).toBeUndefined();
      expect(world.castCircle(from, to, 0.07)?.point.x).toBeCloseTo(1, 3);
      world.dispose();
    });

    it('reports how far along the path the hit was', async () => {
      const world = await RapierPhysicsWorld.create();
      world.addStaticBox({ center: new Vec2(0, 5), width: 2, depth: 2, heading: 0 });
      world.step(DT);
      const hit = world.castCircle(Vec2.ZERO, new Vec2(0, 10), 0.1);
      // The circle's front touches z = 4 when its center is at 3.9: 39% of the way.
      expect(hit?.fraction).toBeCloseTo(0.39, 3);
      world.dispose();
    });

    it('starting already touching or inside a box: the hit is on the nearest face, facing out', async () => {
      const world = await RapierPhysicsWorld.create();
      // The slice's left wall: 1 u thick, 46 u long, its inner face at x = -23.
      world.addStaticBox({ center: new Vec2(-23.5, 0), width: 1, depth: 46, heading: 0 });
      world.step(DT);
      for (const x of [-22.95, -23, -23.1]) {
        const hit = world.castCircle(new Vec2(x, 9), new Vec2(x - 1, 9), 0.07);
        expect(hit?.fraction).toBe(0);
        expect(hit?.point.x).toBeCloseTo(-23, 3);
        expect(hit?.point.z).toBeCloseTo(9, 3);
        expect(hit?.normal.x).toBeCloseTo(1, 3);
        expect(hit?.normal.z).toBeCloseTo(0, 3);
      }
      world.dispose();
    });

    it('a shot starting a hair short of a wall lands where it stopped, not metres along it (M7-4a)', async () => {
      const world = await RapierPhysicsWorld.create();
      world.addStaticBox({ center: new Vec2(-23.5, 0), width: 1, depth: 46, heading: 0 });
      world.step(DT);
      // The exact cast a soak run caught: Rapier puts the contact at (-23.505, 0.005).
      const from = new Vec2(-22.93526399013677, 4.225914745835555);
      const to = new Vec2(-23.967798668719816, 5.06950819963969);
      const hit = world.castCircle(from, to, 0.06);
      expect(hit?.point.x).toBeCloseTo(-23, 2);
      expect(hit?.point.z).toBeCloseTo(4.23, 2);
      world.dispose();
    });

    it('ignores the given body', async () => {
      const world = await RapierPhysicsWorld.create();
      const box = world.addStaticBox({ center: new Vec2(0, 5), width: 2, depth: 2, heading: 0 });
      world.step(DT);
      expect(world.castCircle(Vec2.ZERO, new Vec2(0, 10), 0.1, box)).toBeUndefined();
      world.dispose();
    });
  });
});
