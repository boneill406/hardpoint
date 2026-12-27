import { describe, expect, it } from 'vitest';
import type { FloorDef, RoomDef } from '../../../src/sim/arena/FloorDef';
import { generateFloor } from '../../../src/sim/arena/generateFloor';
import { Prop } from '../../../src/sim/arena/Prop';
import { Rng } from '../../../src/sim/core/Rng';
import type { SimDebugAction } from '../../../src/sim/core/SimDebugAction';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import type { Vec2 } from '../../../src/sim/core/Vec2';
import { TestBench } from '../../../src/sim/debug/TestBench';
import { NAV_GRID } from '../../../src/sim/defs/ai';
import { ALLIES } from '../../../src/sim/defs/allies';
import { CAMPAIGN, CAMPAIGN_FLOOR } from '../../../src/sim/defs/campaign';
import {
  CampaignMode,
  waveTarget,
  type CampaignOptions,
} from '../../../src/sim/modes/CampaignMode';
import { PlayerController } from '../../../src/sim/vehicles/controllers/PlayerController';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import {
  IDLE_COMMAND,
  type PlayerId,
  type VehicleCommand,
} from '../../../src/sim/vehicles/VehicleCommand';

interface Run {
  readonly sim: Simulation;
  readonly mode: CampaignMode;
  readonly floor: FloorDef;
  readonly started: SimEvents['WaveStarted'][];
  readonly cleared: SimEvents['WaveCleared'][];
}

/** Floors are the costly part, so each seed's is made once. */
const floors = new Map<number, FloorDef>();
function floorFor(seed: number): FloorDef {
  const made = floors.get(seed) ?? generateFloor(new Rng(seed), CAMPAIGN_FLOOR, NAV_GRID);
  floors.set(seed, made);
  return made;
}

async function setUp(options: Partial<CampaignOptions> = {}, seed = 3): Promise<Run> {
  const floor = floorFor(seed);
  const mode = new CampaignMode(CAMPAIGN, floor, { playerId: 1, ...options });
  const physics = await RapierPhysicsWorld.create();
  const bench = new TestBench({ gates: CAMPAIGN, waves: mode });
  const sim = new Simulation({ seed, physics, arena: floor.arena, mode, bench });
  const started: SimEvents['WaveStarted'][] = [];
  const cleared: SimEvents['WaveCleared'][] = [];
  sim.events.on('WaveStarted', (event) => started.push(event));
  sim.events.on('WaveCleared', (event) => cleared.push(event));
  return { sim, mode, floor, started, cleared };
}

function tankOf({ sim }: Run, player: PlayerId): Vehicle {
  const tank = sim.world
    .ofType(Vehicle)
    .find((vehicle) => vehicle.faction === 'player' && vehicle.piloted && ownedBy(vehicle, player));
  if (tank === undefined) {
    throw new Error(`no tank for player ${player}`);
  }
  return tank;
}

function ownedBy(vehicle: Vehicle, player: PlayerId): boolean {
  return vehicle.controller instanceof PlayerController && vehicle.controller.playerId === player;
}

function tick(run: Run, ticks: number, commands = new Map<PlayerId, VehicleCommand>()): void {
  for (let i = 0; i < ticks; i++) {
    run.sim.tick(commands);
    run.sim.events.flush();
  }
}

function act(run: Run, actions: SimDebugAction[]): void {
  run.sim.tick(new Map(), actions);
  run.sim.events.flush();
}

/** Steers `player` one tick along the nav grid toward `goal`. */
function steer(run: Run, player: PlayerId, goal: Vec2): VehicleCommand {
  const tank = tankOf(run, player);
  const path = run.sim.queries.findPath(tank.transform.position, goal, tank.id);
  const next = path?.find((point) => point.distanceTo(tank.transform.position) > 1.2) ?? goal;
  const turn = next.sub(tank.transform.position).heading() - tank.transform.heading;
  const off = Math.atan2(Math.sin(turn), Math.cos(turn));
  const throttle = Math.abs(off) < 0.5 ? 0.8 : 0;
  return { ...IDLE_COMMAND, throttle, turn: Math.max(-1, Math.min(1, off * 3)) };
}

/** Drives `players` to `goal` until the run leaves `exploring` or `seconds` pass. */
function driveTo(run: Run, goal: Vec2, players: readonly PlayerId[] = [1], seconds = 40): void {
  for (let i = 0; i < seconds * 60 && run.mode.status.phase === 'exploring'; i++) {
    tick(run, 1, new Map(players.map((player) => [player, steer(run, player, goal)])));
  }
}

function neighbor(run: Run): RoomDef {
  const door = run.floor.doors.find((candidate) => candidate.rooms.includes(0));
  const room = run.floor.rooms.find((r) => r.id !== 0 && door?.rooms.includes(r.id) === true);
  if (room === undefined) {
    throw new Error('no room beside the start');
  }
  return room;
}

const doors = ({ sim }: Run): Prop[] => sim.world.ofType(Prop).filter((p) => p.kind === 'door');

const inRoom = (room: RoomDef, at: Vec2): boolean =>
  Math.abs(at.x - room.center.x) <= room.width / 2 &&
  Math.abs(at.z - room.center.z) <= room.depth / 2;

/** Beats the wave in progress at once, through the playtest panel's skip. */
function beatWave(run: Run): void {
  act(run, [{ kind: 'skipWave' }]);
}

describe('CampaignMode', () => {
  it('starts in a quiet room with its doors open, every other door shut', async () => {
    const run = await setUp();
    tick(run, 30);
    expect(run.mode.status).toMatchObject({
      kind: 'campaign',
      phase: 'exploring',
      conquered: 0,
      fights: 9,
    });
    const open = run.floor.doors.filter((door) => door.rooms.includes(0)).length;
    expect(doors(run)).toHaveLength(run.floor.doors.length - open);
    expect(run.started).toEqual([]);
  });

  it('generates rooms of 52 × 44, nine to take, harder the further from the start', () => {
    const floor = floorFor(3);
    expect(floor.rooms).toHaveLength(10);
    expect(floor.rooms.every((room) => room.width === 52 && room.depth === 44)).toBe(true);
    const difficulties = floor.rooms.slice(1).map((room) => room.difficulty);
    expect(Math.min(...difficulties)).toBeCloseTo(9);
    expect(Math.max(...difficulties)).toBeCloseTo(39);
  });

  it("shuts a room's doors when you drive in, and its waves come from its own gates", async () => {
    const run = await setUp();
    const room = neighbor(run);
    driveTo(run, room.center);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 1, waves: 5 });
    expect(run.started).toEqual([expect.objectContaining({ wave: 1, waves: 5 })]);
    expect(run.mode.mapStatus).toMatchObject({ phase: 'fighting', room: room.id });
    const shut = run.floor.doors.filter((door) => door.rooms.includes(room.id));
    for (const door of shut) {
      expect(
        doors(run).some((prop) => prop.transform.position.distanceTo(door.box.center) < 0.01),
      ).toBe(true);
    }
    tick(run, 60 * 12);
    const enemies = run.sim.world.ofType(Vehicle).filter((vehicle) => vehicle.faction !== 'player');
    expect(enemies.length).toBeGreaterThan(0);
    expect(enemies.every((enemy) => inRoom(room, enemy.transform.position))).toBe(true);
  });

  it('brings allies left outside into the room as its doors shut, each as hurt as he was', async () => {
    const run = await setUp({ allies: ALLIES });
    const room = neighbor(run);
    const before = run.mode.allyGroups.map((group) => group.members.length);
    const first = run.mode.allyGroups[0]?.members[0];
    const hurt = first === undefined ? undefined : run.sim.world.get(first);
    if (hurt instanceof Vehicle) {
      hurt.health.damage(hurt.health.max / 2);
    }
    // Drive in fast enough that the allies can't keep up.
    driveTo(run, room.center);
    expect(run.mode.status.phase).toBe('banner');
    const groups = run.mode.allyGroups;
    expect(groups.map((group) => group.members.length)).toEqual(before);
    const members = groups.flatMap((group) => group.members.map((id) => run.sim.world.get(id)));
    expect(members.every((member) => member !== undefined)).toBe(true);
    for (const member of members) {
      expect(inRoom(room, member?.transform.position ?? room.center)).toBe(true);
    }
    const leader = groups[0]?.members[0];
    const now = leader === undefined ? undefined : run.sim.world.get(leader);
    expect(now instanceof Vehicle && now.health.current).toBeCloseTo(
      now instanceof Vehicle ? now.health.max / 2 : 0,
    );
  });

  it('waits for every player before shutting a room', async () => {
    const run = await setUp({ partners: [2] });
    driveTo(run, neighbor(run).center, [1], 25);
    expect(run.mode.status).toMatchObject({ phase: 'exploring', waiting: true });
    driveTo(run, neighbor(run).center, [1, 2], 40);
    expect(run.mode.status).toMatchObject({ phase: 'banner', waiting: false });
  });

  it('holds a room after its fifth wave: armor full, its doors open, more allies', async () => {
    const run = await setUp({ allies: ALLIES });
    const room = neighbor(run);
    const alliesAtStart = run.mode.allyGroups.length;
    driveTo(run, room.center);
    for (let wave = 1; wave <= 5; wave++) {
      expect(run.mode.status.wave).toBe(wave);
      beatWave(run); // banner → cleared, or the last → conquered
      if (wave < 5) {
        beatWave(run); // → breather
        beatWave(run); // → the next wave
      }
    }
    expect(run.cleared.map((event) => event.wave)).toEqual([1, 2, 3, 4, 5]);
    expect(run.mode.status).toMatchObject({ phase: 'conquered', conquered: 1 });
    const tank = tankOf(run, 1);
    expect(tank.health.current).toBe(tank.health.max);
    expect(run.mode.allyGroups.length).toBeGreaterThanOrEqual(alliesAtStart);
    beatWave(run); // "ROOM CONQUERED" over
    expect(run.mode.status.phase).toBe('exploring');
    expect(run.mode.mapStatus.clearedRooms).toContain(room.id);
    const leadingOn = run.floor.doors.filter((door) =>
      door.rooms.some((id) => id === 0 || id === room.id),
    );
    expect(doors(run)).toHaveLength(run.floor.doors.length - leadingOn.length);
  });

  it('aims each wave in a room higher than the one before, and co-op higher still', () => {
    const targets = [1, 2, 3, 4, 5].map((wave) => waveTarget(CAMPAIGN, 9, wave));
    expect(targets[0]).toBe(9);
    targets.slice(1).forEach((target, i) => expect(target).toBeGreaterThan(targets[i] ?? 0));
    expect(targets[4]).toBeCloseTo(9 * 1.35 ** 4);
    expect(waveTarget(CAMPAIGN, 9, 1, 1.5)).toBeCloseTo(13.5);
  });

  it('with open doors, starts a room at once and keeps the rooms you hold open to it', async () => {
    const run = await setUp({ partners: [2], doors: 'open' });
    const room = neighbor(run);
    const shutBefore = doors(run).length;
    driveTo(run, room.center, [1]);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 1, waiting: false });
    expect(doors(run)).toHaveLength(shutBefore);
    expect(run.mode.mapStatus).toMatchObject({ phase: 'fighting', doorsStayOpen: true });
  });

  it('is lost when every player tank is gone at once', async () => {
    const run = await setUp({ partners: [2] });
    for (const player of [1, 2] as const) {
      const tank = tankOf(run, player);
      tank.health.floor = 0;
      run.sim.world.remove(tank.id);
    }
    tick(run, 2);
    expect(run.mode.status.phase).toBe('defeat');
    expect(run.mode.outcome).toBe('defeat');
  });
});
