import { describe, expect, it } from 'vitest';
import { Lockstep, type TickInput } from '../../../src/app/coop/Lockstep';
import {
  decodeAction,
  encodeAction,
  encodeCommand,
  roundTrip,
  type WireAction,
} from '../../../src/app/coop/wire';
import { WEAPONS } from '../../../src/sim/defs/weapons';
import { worldPrint } from '../../../src/app/coop/worldPrint';
import { TEST_SPAWNS } from '../../../src/app/testPanelActions';
import { Simulation } from '../../../src/sim/core/Simulation';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { SLICE_WAVES } from '../../../src/sim/defs/waves';
import { WaveSurvivalMode } from '../../../src/sim/modes/WaveSurvivalMode';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';

const drive = (tick: number, seat: number): VehicleCommand => ({
  throttle: Math.sin(tick / 20 + seat),
  turn: Math.cos(tick / 33) * 0.5,
  aimPoint: new Vec2(Math.sin(tick / 15) * 10, 5 + seat),
  firePrimary: tick % 50 < 10,
  fireSecondary: tick % 7 === 0,
});

const input = (command: VehicleCommand): TickInput => ({
  command: encodeCommand(command),
  actions: [],
});

describe('co-op wire (ADR-0010)', () => {
  it('a command crosses as the very same numbers, -0 aside', () => {
    const command = drive(17, 1);
    expect(roundTrip(command)).toEqual({ ...command, fireUtility: false });
    expect(roundTrip({ ...command, aimPoint: new Vec2(-0, 1) }).aimPoint?.x).toBe(0);
  });

  it('a refit goes as its weapon id, and comes back as the same weapon on the same vehicle', () => {
    const weapon = WEAPONS['railgun'];
    if (weapon === undefined) throw new Error('no railgun');
    const refit = { kind: 'refit', vehicle: 2, hardpoint: 'main', weapon } as const;
    const wire = encodeAction(refit);
    expect(wire).toEqual({ kind: 'refit', vehicle: 2, hardpoint: 'main', weapon: 'railgun' });
    expect(decodeAction(JSON.parse(JSON.stringify(wire)) as WireAction)).toEqual(refit);
  });

  it('a spawn goes as its button, and comes back as the same enemy def', () => {
    const enemy = TEST_SPAWNS[3]?.enemy;
    if (enemy === undefined) throw new Error('no spawn');
    const wire = encodeAction({ kind: 'spawn', enemy, at: new Vec2(1, 2), facing: new Vec2(3, 4) });
    expect(wire).toEqual({ kind: 'spawn', enemy: 3, at: [1, 2], facing: [3, 4] });
    const back = wire === undefined ? undefined : decodeAction(wire);
    expect(back).toMatchObject({ kind: 'spawn', at: new Vec2(1, 2) });
    expect(back?.kind === 'spawn' && back.enemy).toBe(enemy);
  });
});

describe('Lockstep (ADR-0010)', () => {
  it('the first ticks run idle; after that a tick waits for both players', () => {
    const step = new Lockstep(1, [1, 2], 2);
    expect(step.ready()).toBe(true);
    expect(step.schedule(input(drive(0, 1)))).toBe(2);
    step.take();
    expect(step.schedule(input(drive(1, 1)))).toBe(3);
    step.take();
    expect(step.ready()).toBe(false); // tick 2: player 2's input hasn't come
    step.receive(2, 2, input(drive(2, 2)));
    expect(step.ready()).toBe(true);
    const { commands } = step.take();
    expect([...commands.keys()]).toEqual([1, 2]);
    expect(commands.get(2)?.throttle).toBe(drive(2, 2).throttle);
  });

  it('fingerprints that differ for the same tick mark the run out of sync', () => {
    const step = new Lockstep(1, [1, 2], 2);
    step.printLocal(30, 'a');
    step.printRemote(30, 'a');
    expect(step.outOfSync).toBeUndefined();
    step.printRemote(60, 'b');
    step.printLocal(60, 'c');
    expect(step.outOfSync).toBe(60);
  });

  it('two machines in lockstep play the same co-op wave run, tick for tick', async () => {
    const machine = async (seat: number) => {
      const mode = new WaveSurvivalMode(
        { ...SLICE_WAVES, player: PLAYER_TANK },
        { playerId: 1, partners: [2] },
      );
      const simulation = new Simulation({
        seed: 77,
        physics: await RapierPhysicsWorld.create(),
        arena: SLICE_ARENA,
        mode,
      });
      return { seat, simulation, step: new Lockstep(seat, [1, 2], 3) };
    };
    const machines = [await machine(1), await machine(2)];
    const [a, b] = machines;
    if (a === undefined || b === undefined) throw new Error('no machines');
    const prints: string[][] = [[], []];
    // Machine 2 runs in bursts and lags behind, as a slower frame rate would.
    for (let frame = 0; frame < 1200; frame++) {
      machines.forEach((m, index) => {
        const runs = index === 0 ? 1 : frame % 3 === 0 ? 3 : 0;
        for (let i = 0; i < runs && m.step.ready(); i++) {
          const tick = m.step.schedule(input(drive(m.step.tick, m.seat)));
          const other = m === a ? b : a;
          other.step.receive(m.seat, tick, input(drive(m.step.tick, m.seat)));
          const { commands, actions } = m.step.take();
          m.simulation.tick(commands, actions);
          if (m.step.tick % 60 === 0) {
            prints[index]?.push(worldPrint(m.simulation.world.all()));
          }
        }
      });
    }
    const [first, second] = prints;
    expect(first?.length).toBeGreaterThan(10);
    expect(second?.slice(0, 10)).toEqual(first?.slice(0, 10));
    machines.forEach((m) => m.simulation.dispose());
  });

  it("host mode: the guest counts the ticks it has in hand, and plays the host's game tick for tick", async () => {
    const machine = async (seat: number) => {
      const mode = new WaveSurvivalMode(
        { ...SLICE_WAVES, player: PLAYER_TANK },
        { playerId: 1, partners: [2] },
      );
      const simulation = new Simulation({
        seed: 91,
        physics: await RapierPhysicsWorld.create(),
        arena: SLICE_ARENA,
        mode,
      });
      return { simulation, step: new Lockstep(seat, [1, 2], 0) };
    };
    const host = await machine(1);
    const guest = await machine(2);
    const prints: string[][] = [[], []];
    const print = (index: number, m: typeof host): void => {
      if (m.step.tick % 60 === 0) prints[index]?.push(worldPrint(m.simulation.world.all()));
    };
    let guestCommand = input(drive(0, 2));
    const inFlight: { tick: number; inputs: TickInput[] }[] = [];
    for (let frame = 0; frame < 900; frame++) {
      // The host never waits: its own input and the guest's latest.
      const tick = host.step.schedule(input(drive(host.step.tick, 1)));
      const sent = [input(drive(tick, 1)), guestCommand];
      host.step.receive(2, tick, guestCommand);
      const { commands, actions } = host.step.take();
      host.simulation.tick(commands, actions);
      print(0, host);
      inFlight.push({ tick, inputs: sent });
      // The guest hears in bursts, and runs all it has every fourth frame.
      if (frame % 4 === 3) {
        for (const { tick: t, inputs } of inFlight.splice(0)) {
          inputs.forEach((one, seat) => guest.step.receive(seat + 1, t, one));
        }
        expect(guest.step.readyAhead()).toBe(host.step.tick - guest.step.tick);
        while (guest.step.ready()) {
          const ran = guest.step.take();
          guest.simulation.tick(ran.commands, ran.actions);
          print(1, guest);
        }
        guestCommand = input(drive(guest.step.tick, 2));
      }
    }
    expect(guest.step.readyAhead()).toBe(0);
    expect(prints[0]?.length).toBe(15);
    expect(prints[1]).toEqual(prints[0]);
    host.simulation.dispose();
    guest.simulation.dispose();
  });
});
