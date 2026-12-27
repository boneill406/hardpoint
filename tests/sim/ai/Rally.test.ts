import { describe, expect, it } from 'vitest';
import { RALLY, rallyPoint } from '../../../src/sim/ai/Rally';
import { Squad } from '../../../src/sim/ai/Squad';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { INSURGENT_AI, RIFLE_AI, SCOUT_AI } from '../../../src/sim/defs/ai';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { AiController } from '../../../src/sim/vehicles/controllers/AiController';
import { InfantryController } from '../../../src/sim/vehicles/controllers/InfantryController';
import { ScoutController } from '../../../src/sim/vehicles/controllers/ScoutController';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import type { VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { FakeWorld, fakeVehicle, type FakeVehicle } from './fakeWorld';

const piloted = (id: number, faction: Faction, at: Vec2): FakeVehicle => ({
  ...fakeVehicle(id, faction, at),
  piloted: true,
});

/** A unit at `from` with nobody to fight, a player of `side` at the origin facing +z. */
function scene(controller: Controller, from: Vec2, side: Faction = 'player') {
  const world = new FakeWorld();
  world.add(piloted(1, side, Vec2.ZERO));
  const me = world.add(fakeVehicle(7, side, from));
  let tick = 0;
  const decide = (): VehicleCommand =>
    controller.decide({ tick: tick++, commands: new Map(), vehicle: me, world });
  return { world, me, decide };
}

const moving = (command: VehicleCommand): boolean =>
  command.throttle !== 0 || (command.move !== undefined && command.move.length() > 0);

describe('Rally: between fights, allies stay with you', () => {
  it('their place is behind the nearest player of their side, spread across by id', () => {
    const world = new FakeWorld();
    world.add(piloted(1, 'player', new Vec2(0, 10)));
    world.add(fakeVehicle(2, 'player', new Vec2(0, 2))); // an AI tank: not a leader
    world.add(piloted(3, 'insurgent', new Vec2(0, 1))); // the other side: not a leader
    const me = world.add(fakeVehicle(7, 'player', Vec2.ZERO));
    const place = rallyPoint(world, me);
    expect(place?.z).toBeCloseTo(10 - RALLY.behind);
    expect(place?.x).toBeCloseTo(((7 % 5) - 2) * RALLY.spread);
  });

  it('with no player on their side there is nowhere to go', () => {
    const world = new FakeWorld();
    const me = world.add(fakeVehicle(7, 'insurgent', Vec2.ZERO));
    world.add(piloted(1, 'player', new Vec2(0, 10)));
    expect(rallyPoint(world, me)).toBeUndefined();
  });

  const kinds: [string, () => Controller][] = [
    ['a tank', () => new AiController(INSURGENT_AI)],
    ['a scout car', () => new ScoutController(SCOUT_AI)],
    ['a soldier', () => new InfantryController(RIFLE_AI, new Squad(RIFLE_AI.squad))],
  ];
  for (const [name, make] of kinds) {
    it(`${name} on your side with no enemy left comes after you`, () => {
      const s = scene(make(), new Vec2(0, -25));
      expect(moving(s.decide())).toBe(true);
    });

    it(`${name} that is already in its place behind you waits there`, () => {
      const s = scene(make(), new Vec2(((7 % 5) - 2) * RALLY.spread, -RALLY.behind));
      expect(moving(s.decide())).toBe(false);
    });

    it(`${name} of the enemy with nobody left to fight still stands`, () => {
      const world = new FakeWorld();
      const me = world.add(fakeVehicle(7, 'insurgent', new Vec2(0, -25)));
      const command = make().decide({ tick: 0, commands: new Map(), vehicle: me, world });
      expect(moving(command)).toBe(false);
    });
  }
});
