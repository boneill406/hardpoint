import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import { Squad } from '../../../../src/sim/ai/Squad';
import { RIFLE_AI } from '../../../../src/sim/defs/ai';
import { IDLE_COMMAND, type VehicleCommand } from '../../../../src/sim/vehicles/VehicleCommand';
import { InfantryController } from '../../../../src/sim/vehicles/controllers/InfantryController';
import { FakeWorld, fakeVehicle, type FakeVehicle } from '../../ai/fakeWorld';

function scene(from: Vec2): {
  world: FakeWorld;
  me: FakeVehicle;
  leader: InfantryController;
  decide: (ticks?: number) => VehicleCommand;
} {
  const world = new FakeWorld();
  world.add(fakeVehicle(1, 'player', Vec2.ZERO));
  const me = world.add(fakeVehicle(2, 'insurgent', from));
  const leader = new InfantryController(RIFLE_AI, new Squad(RIFLE_AI.squad));
  let tick = 0;
  const decide = (ticks = 1): VehicleCommand => {
    let command = IDLE_COMMAND;
    for (let i = 0; i < ticks; i++) {
      command = leader.decide({ tick: tick++, commands: new Map(), vehicle: me, world });
    }
    return command;
  };
  return { world, me, leader, decide };
}

/** Puts it at its spot, facing the player, and lets it take aim. */
function inPosition(): ReturnType<typeof scene> {
  const s = scene(new Vec2(0, 18));
  s.decide(40);
  s.me.transform = { position: s.leader.debug.spot ?? Vec2.ZERO, heading: 0 };
  s.me.turret = { heading: s.me.transform.position.scale(-1).heading() };
  s.decide(2);
  return s;
}

describe('InfantryController', () => {
  it('walks toward a spot in range, not shooting on the way', () => {
    const s = scene(new Vec2(0, 24));
    const command = s.decide(40);
    expect(s.leader.debug.state).toBe('advance');
    expect(command.move?.length()).toBeGreaterThan(0.7);
    expect(command.firePrimary).toBe(false);
    expect(s.leader.debug.spot?.length()).toBeLessThanOrEqual(RIFLE_AI.maxRange);
  });

  it('once there, stands still and shoots', () => {
    const s = inPosition();
    const command = s.decide();
    expect(s.leader.debug.state).toBe('engage');
    expect(command.firePrimary).toBe(true);
    expect(command.move).toBeUndefined();
  });

  it('moves on after standing long enough', () => {
    const s = inPosition();
    s.decide(RIFLE_AI.shootTime * 1.2 * 60 + 5);
    expect(s.leader.debug.state).not.toBe('engage');
  });

  it('seeing you in his range, shoots from a step away at most, not a walk (P2b)', () => {
    const s = scene(new Vec2(0, 18));
    s.decide(60);
    expect(s.leader.debug.state).toBe('engage');
    expect(s.leader.debug.spot?.distanceTo(new Vec2(0, 18))).toBeLessThanOrEqual(2.5);
  });

  it('goes elsewhere when it cannot see from the spot it reached', () => {
    const s = scene(new Vec2(0, 24));
    s.decide(40);
    const first = s.leader.debug.spot ?? Vec2.ZERO;
    // A step short of it, behind something: every other place sees the target.
    const short = first.add(new Vec2(0.2, 0));
    s.me.transform = { position: short, heading: 0 };
    s.world.sight = (from) => from.distanceTo(short) > 0.05;
    s.decide(40);
    expect(s.leader.debug.spot?.distanceTo(short)).toBeGreaterThan(1);
  });

  it('holds fire with its own side in the way', () => {
    const s = inPosition();
    s.world.add(fakeVehicle(3, 'insurgent', s.me.transform.position.scale(0.5)));
    expect(s.decide().firePrimary).toBe(false);
    expect(s.leader.debug.allyInLine).toBe(true);
  });

  it('stays put and silent while smoke hides the target, then carries on', () => {
    const s = inPosition();
    s.world.sight = (_from, _to, line) => line?.throughSmoke === true;
    const command = s.decide(60);
    expect(s.leader.debug.state).toBe('blind');
    expect(command).toEqual(IDLE_COMMAND);
    s.world.sight = () => true;
    s.decide(2);
    expect(s.leader.debug.state).not.toBe('blind');
  });

  it('keeps its head down while pinned', () => {
    const s = inPosition();
    s.me.pinned = true;
    expect(s.decide()).toEqual(IDLE_COMMAND);
    expect(s.leader.debug.state).toBe('pinned');
  });
});
