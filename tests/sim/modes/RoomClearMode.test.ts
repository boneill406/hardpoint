import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../../src/sim/arena/generateFloor';
import type { FloorDef } from '../../../src/sim/arena/FloorDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { Rng } from '../../../src/sim/core/Rng';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { Vec2 } from '../../../src/sim/core/Vec2';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { ROOM_FLOOR, ROOM_RUN } from '../../../src/sim/defs/rooms';
import { floorDifficulty } from '../../../src/sim/modes/fightScore';
import { mixOf } from '../../../src/sim/modes/generateFight';
import { RoomClearMode, type RoomClearDef } from '../../../src/sim/modes/RoomClearMode';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';

interface Run {
  readonly sim: Simulation;
  readonly mode: RoomClearMode;
  readonly floor: FloorDef;
}

async function setUp(seed = 3, run: RoomClearDef = ROOM_RUN): Promise<Run> {
  const floor = generateFloor(new Rng(seed), ROOM_FLOOR, NAV_GRID);
  const mode = new RoomClearMode(run, floor, { playerId: 1 });
  const physics = await RapierPhysicsWorld.create();
  return { sim: new Simulation({ seed, physics, arena: floor.arena, mode }), mode, floor };
}

function playerOf({ sim }: Run): Vehicle {
  const player = sim.world.ofType(Vehicle).find((vehicle) => vehicle.faction === 'player');
  if (player === undefined) {
    throw new Error('no player');
  }
  return player;
}

function tick(run: Run, ticks: number, command: VehicleCommand = IDLE_COMMAND): void {
  for (let i = 0; i < ticks; i++) {
    run.sim.tick(new Map([[1, command]]));
  }
}

const doorsShut = ({ sim }: Run): Prop[] =>
  sim.world.ofType(Prop).filter((prop) => prop.kind === 'door');

/** Drives along the nav grid to `goal`, or gives up after `seconds`. */
function driveTo(run: Run, goal: Vec2, seconds = 30): void {
  const player = playerOf(run);
  for (let i = 0; i < seconds * 60 && run.mode.status.phase === 'exploring'; i++) {
    const path = run.sim.queries.findPath(player.transform.position, goal, player.id);
    const next = path?.find((point) => point.distanceTo(player.transform.position) > 1.2) ?? goal;
    const turn = next.sub(player.transform.position).heading() - player.transform.heading;
    const off = Math.atan2(Math.sin(turn), Math.cos(turn));
    const throttle = Math.abs(off) < 0.5 ? 0.7 : 0;
    tick(run, 1, { ...IDLE_COMMAND, throttle, turn: Math.max(-1, Math.min(1, off * 3)) });
  }
}

function firstFight(run: Run): Vec2 {
  const next = run.floor.doors.find((door) => door.rooms.includes(0));
  const room = run.floor.rooms.find(
    (candidate) => candidate.id !== 0 && next?.rooms.includes(candidate.id),
  );
  if (room === undefined) {
    throw new Error('no room beside the start');
  }
  return room.center;
}

describe('RoomClearMode', () => {
  it('starts in an empty room with its doors open and the rest shut', async () => {
    const run = await setUp();
    tick(run, 60);
    expect(run.mode.status).toMatchObject({ phase: 'exploring', cleared: 0, fights: 6, room: 0 });
    const open = run.floor.doors.filter((door) => door.rooms.includes(0)).length;
    expect(doorsShut(run)).toHaveLength(run.floor.doors.length - open);
  });

  it('plans a fight for every room but the start, each as hard as its room asks, no mix twice', async () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { mode, floor } = await setUp(seed);
      const fights = floor.rooms.filter((room) => room.difficulty > 0);
      expect(mode.plannedFights.size).toBe(fights.length);
      const { tolerance, leeway } = ROOM_RUN.encounters;
      for (const room of fights) {
        const score = mode.plannedFights.get(room.id)?.score ?? Infinity;
        const near = Math.max(leeway, tolerance * room.difficulty);
        expect(Math.abs(score - room.difficulty)).toBeLessThanOrEqual(near);
      }
      const mixes = [...mode.plannedFights.values()].map(({ lineup }) => mixOf(lineup));
      expect(new Set(mixes).size).toBe(mixes.length);
      expect(mode.status.difficulty).toBeCloseTo(floorDifficulty(floor), 9);
    }
  });

  it('puts every enemy of the fight in the room the moment its doors shut, across it from you', async () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = await setUp(seed);
      const warned: string[] = [];
      run.sim.events.on('GateWarning', ({ gate }) => warned.push(gate));
      driveTo(run, firstFight(run));
      expect(run.mode.status.phase, `seed ${seed}`).toBe('locked');
      const room = run.floor.rooms[run.mode.status.room];
      if (room === undefined) throw new Error('no room');
      const player = playerOf(run).transform.position;
      const enemies = run.sim.world.ofType(Vehicle).filter((v) => v.faction !== 'player');
      expect(enemies.length, `seed ${seed}`).toBeGreaterThan(0);
      for (const enemy of enemies) {
        const { x, z } = enemy.transform.position.sub(room.center);
        expect(Math.abs(x)).toBeLessThan(room.width / 2);
        expect(Math.abs(z)).toBeLessThan(room.depth / 2);
        // Squads stand in ranks toward you from their spot.
        const least = enemy.infantry === undefined ? ROOM_RUN.slots.playerDistance : 4;
        expect(enemy.transform.position.distanceTo(player), `seed ${seed}`).toBeGreaterThan(least);
      }
      tick(run, 60 * 3);
      run.sim.events.flush();
      expect(warned, `seed ${seed}`).toEqual([]);
    }
  });

  it('with gate arrivals, never brings enemies in on the side you came from (P66)', async () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = await setUp(seed, { ...ROOM_RUN, arrival: 'gates' });
      const used: string[] = [];
      run.sim.events.on('GateWarning', ({ gate }) => used.push(gate));
      driveTo(run, firstFight(run));
      const room = run.floor.rooms[run.mode.status.room];
      const door = run.floor.doors.find(
        (d) => d.rooms.includes(0) && d.rooms.includes(room?.id ?? -1),
      );
      if (room === undefined || door === undefined) throw new Error('no way in');
      tick(run, 60 * 8);
      run.sim.events.flush();
      const inward = room.center.sub(door.box.center);
      const deep = inward.length();
      expect(used.length, `seed ${seed}`).toBeGreaterThan(0);
      for (const name of used) {
        const gate = run.floor.arena.gates.find((g) => g.name === name);
        if (gate === undefined) throw new Error(`no gate ${name}`);
        const ahead = gate.position.sub(door.box.center).dot(inward) / deep;
        expect(ahead, `seed ${seed} ${name}`).toBeGreaterThan(2);
      }
    }
  });

  it('shuts you in when you enter a room, then its enemies come', async () => {
    const run = await setUp();
    driveTo(run, firstFight(run));
    expect(run.mode.status.phase).toBe('locked');
    const here = run.mode.status.room;
    for (const door of run.floor.doors.filter((candidate) => candidate.rooms.includes(here))) {
      const shut = doorsShut(run).some(
        (prop) => prop.transform.position.distanceTo(door.box.center) < 0.01,
      );
      expect(shut).toBe(true);
    }
    expect(run.mode.status.enemiesLeft).toBeGreaterThan(0);
    tick(run, 180);
    expect(run.mode.status.phase).toBe('fighting');
    expect(run.sim.world.ofType(Vehicle).length).toBeGreaterThan(1);
  });

  it('opens the doors and repairs you once every enemy is gone', async () => {
    const run = await setUp();
    const player = playerOf(run);
    driveTo(run, firstFight(run));
    tick(run, 180);
    player.health.damage(60);
    const hurt = player.health.current;
    for (let i = 0; i < 1200 && run.mode.status.cleared === 0; i++) {
      for (const vehicle of run.sim.world.ofType(Vehicle)) {
        if (vehicle.faction !== 'player') {
          run.sim.world.remove(vehicle.id);
        }
      }
      tick(run, 1);
    }
    expect(run.mode.status).toMatchObject({ phase: 'exploring', cleared: 1, justCleared: true });
    expect(player.health.current).toBeGreaterThan(hurt);
    tick(run, 2);
    const here = run.mode.status.room;
    const beside = run.floor.doors.filter((door) => door.rooms.includes(here));
    const left = doorsShut(run).map((prop) => prop.transform.position);
    expect(beside.every((door) => !left.some((at) => at.distanceTo(door.box.center) < 0.01))).toBe(
      true,
    );
  });

  it('losing the tank ends the run', async () => {
    const run = await setUp();
    run.sim.world.remove(playerOf(run).id);
    tick(run, 2);
    expect(run.mode.outcome).toBe('defeat');
  });

  it('routes run through open doors and stop at shut ones', async () => {
    const run = await setUp();
    const { position } = playerOf(run).transform;
    tick(run, 1);
    const last = run.floor.rooms.at(-1);
    if (last === undefined) {
      throw new Error('no rooms');
    }
    const ends = (goal: Vec2): number =>
      run.sim.queries.findPath(position, goal)?.at(-1)?.distanceTo(goal) ?? Infinity;
    expect(ends(firstFight(run))).toBeLessThan(4);
    expect(ends(last.center)).toBeGreaterThan(4);
  });
});
