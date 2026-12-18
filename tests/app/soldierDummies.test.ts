import { describe, expect, it } from 'vitest';
import { DUMMY_RESPAWN_SECONDS, dummySpots } from '../../src/app/debugScene';
import { Arena } from '../../src/sim/arena/Arena';
import { closestPointOnHull } from '../../src/sim/combat/splash';
import { Simulation } from '../../src/sim/core/Simulation';
import { DummyRange } from '../../src/sim/debug/DummyRange';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import { SLICE_ARENA } from '../../src/sim/defs/arenas';
import { PLAYER_TANK } from '../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND } from '../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';

// `?dummies=soldiers`: one of every soldier in three places, back 2 s after each death.

describe('soldier dummies', () => {
  const spots = dummySpots('soldiers');

  it('every kind of soldier stands in each of the three rows, facing your start', () => {
    const kinds = new Set(spots.map((spot) => spot.def.name));
    expect(kinds.size).toBe(5);
    expect(spots).toHaveLength(kinds.size * 3);
    for (const { transform } of spots) {
      const start = SLICE_ARENA.playerStart.position;
      expect(transform.heading).toBeCloseTo(start.sub(transform.position).heading(), 9);
    }
  });

  it('every spot is on open ground, clear of the walls and the cover', () => {
    const arena = new Arena(SLICE_ARENA);
    const boxes = [...arena.walls, ...SLICE_ARENA.pillars, ...SLICE_ARENA.crates];
    for (const { transform } of spots) {
      const at = transform.position;
      expect(arena.contains(at)).toBe(true);
      for (const { center, width, depth } of boxes) {
        const box = { width, length: depth };
        const nearest = closestPointOnHull(box, { position: center, heading: 0 }, at);
        expect(nearest.distanceTo(at)).toBeGreaterThanOrEqual(0.4);
      }
    }
  });

  it('one shot dead by your cannon stands up again at his spot 2 s later', async () => {
    const target = spots[1];
    if (target === undefined) throw new Error('no spot');
    const simulation = new Simulation({
      seed: 1,
      physics: await RapierPhysicsWorld.create(),
      arena: SLICE_ARENA,
      mode: new DummyRange([target], DUMMY_RESPAWN_SECONDS),
    });
    const aimPoint = target.transform.position;
    const tank = createVehicle(PLAYER_TANK, {
      transform: SLICE_ARENA.playerStart,
      faction: 'player',
      controller: new ScriptedController((tick) => ({
        ...IDLE_COMMAND,
        aimPoint,
        firePrimary: tick > 90 && tick < 100,
      })),
    });
    simulation.world.add(tank);
    const soldier = (): Vehicle | undefined =>
      simulation.world.ofType(Vehicle).find((vehicle) => vehicle.def === target.def);
    const first = soldier()?.id;
    const killed: number[] = [];
    simulation.events.on('EntityDestroyed', ({ id }) => {
      if (id === first) killed.push(simulation.tickCount);
    });
    let back = false;
    for (let tick = 0; tick < 60 * 5 && !back; tick++) {
      simulation.tick(new Map());
      simulation.events.flush();
      back = killed.length > 0 && soldier() !== undefined;
    }
    expect(killed).toHaveLength(1);
    const after = simulation.tickCount - (killed[0] ?? 0);
    expect(after / 60).toBeGreaterThanOrEqual(DUMMY_RESPAWN_SECONDS);
    expect(after / 60).toBeLessThan(DUMMY_RESPAWN_SECONDS + 0.1);
    expect(soldier()?.transform.position.distanceTo(aimPoint)).toBeLessThan(0.01);
    simulation.dispose();
  });
});
