import { describe, expect, it } from 'vitest';
import { generateArena } from '../../../../src/sim/arena/generateArena';
import { Prop } from '../../../../src/sim/arena/Prop';
import { Rng } from '../../../../src/sim/core/Rng';
import { Simulation } from '../../../../src/sim/core/Simulation';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../../src/sim/debug/ScriptedController';
import { NAV_GRID, SCOUT_AI } from '../../../../src/sim/defs/ai';
import { WAVE_ARENA } from '../../../../src/sim/defs/arenas';
import { PLAYER_TANK, SCOUT } from '../../../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../../src/sim/vehicles/VehicleFactory';
import { ScoutController } from '../../../../src/sim/vehicles/controllers/ScoutController';

/** Points on the hull's outline per side, for measuring how close it is to a box. */
const OUTLINE_STEPS = 16;
/** Closer than this (u) to cover counts as touching. */
const TOUCHING = 0.03;

/** How far (u) a vehicle's outline is from a prop's box: negative inside it. */
function gapTo(
  center: Vec2,
  heading: number,
  half: { length: number; width: number },
  prop: Prop,
): number {
  const forward = Vec2.fromHeading(heading);
  const right = forward.rotate(Math.PI / 2);
  const propForward = Vec2.fromHeading(prop.transform.heading);
  const propRight = propForward.rotate(Math.PI / 2);
  let nearest = Infinity;
  for (let i = 0; i <= OUTLINE_STEPS; i++) {
    const t = -1 + (2 * i) / OUTLINE_STEPS;
    for (const [across, along] of [
      [t, 1],
      [t, -1],
      [1, t],
      [-1, t],
    ] as const) {
      const point = center
        .add(right.scale(across * half.width))
        .add(forward.scale(along * half.length));
      const offset = point.sub(prop.transform.position);
      const x = Math.abs(offset.dot(propRight)) - prop.size.width / 2;
      const z = Math.abs(offset.dot(propForward)) - prop.size.depth / 2;
      const outside = Math.hypot(Math.max(x, 0), Math.max(z, 0));
      nearest = Math.min(nearest, outside > 0 ? outside : Math.max(x, z));
    }
  }
  return nearest;
}

/** Seconds a scout circling a still tank spends touching cover, over `seconds` of a generated wave arena. */
async function secondsTouching(seed: number, seconds: number): Promise<number> {
  const arena = generateArena(new Rng(seed), WAVE_ARENA, NAV_GRID);
  const simulation = new Simulation({ seed, physics: await RapierPhysicsWorld.create(), arena });
  simulation.world.add(
    createVehicle(
      { ...PLAYER_TANK, invincible: true },
      {
        transform: arena.playerStart,
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      },
    ),
  );
  const scout = simulation.world.add(
    createVehicle(SCOUT, {
      transform: { position: arena.playerStart.position.add(new Vec2(0, 12)), heading: Math.PI },
      faction: 'insurgent',
      controller: new ScoutController(SCOUT_AI),
    }),
  );
  const half = { length: SCOUT.hull.length / 2, width: SCOUT.hull.width / 2 };
  let touching = 0;
  for (let tick = 0; tick < seconds * 60; tick++) {
    simulation.tick(new Map());
    simulation.events.flush();
    const { position, heading } = scout.transform;
    const props = simulation.world.ofType(Prop);
    if (props.some((prop) => gapTo(position, heading, half, prop) < TOUCHING)) {
      touching++;
    }
  }
  simulation.dispose();
  return touching / 60;
}

describe('the scout round cover (playtest E14)', () => {
  // Seeds 1 and 4 snagged most before the look-out: 7.7 s and 6.8 s against cover a minute.
  it('circling a still tank, it hardly touches cover: it backs up turning before its nose meets a crate', async () => {
    const total = (await secondsTouching(1, 60)) + (await secondsTouching(4, 60));
    expect(total).toBeLessThan(2);
  });
});
