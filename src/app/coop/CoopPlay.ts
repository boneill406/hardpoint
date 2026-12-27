import type { SimDebugAction } from '../../sim/core/SimDebugAction';
import type { Simulation } from '../../sim/core/Simulation';
import type { PlayerId, VehicleCommand } from '../../sim/vehicles/VehicleCommand';
import type { CoopStatus } from '../../ui/CoopStatus';
import { CoopLink, type CoopRun } from './CoopLink';
import { Lockstep } from './Lockstep';
import { encodeAction, encodeCommand, type WireAction } from './wire';
import { worldPrint } from './worldPrint';

/** The two players, in seat order (the relay seats the first page to join as 1). */
export const COOP_SEATS: readonly PlayerId[] = [1, 2];

/** How many ticks ahead each machine's input is sent: 4 ticks, 67 ms, room for wifi's jitter. */
const INPUT_DELAY = 4;

/** At most this many ticks run in one frame to catch up after waiting for the other machine. */
const MAX_CATCH_UP = 6;

/** Every this many ticks (half a second) both machines compare fingerprints of their worlds. */
const PRINT_EVERY = 30;

/** Waiting longer than this (ms) for the other machine's input says so on screen. */
const SAY_WAITING_MS = 600;

/**
 * This machine's side of a co-op run (ADR-0010): joins the relay, takes the
 * runs it deals (seed and number), and steps the simulation in lockstep with
 * the other machine. The app calls `step` instead of ticking the sim itself,
 * and restarts when `takeRun` hands it a new run.
 */
export class CoopPlay {
  private readonly link: CoopLink;
  private seatNumber: PlayerId = 0;
  private lockstep: Lockstep | undefined;
  private budget = 0;
  private pendingRun: CoopRun | undefined;
  private resolveFirst: ((run: CoopRun) => void) | undefined;
  private lastTickMs = 0;
  private trouble: string | undefined;
  /** The first run the relay deals, once both players are in. */
  readonly firstRun: Promise<CoopRun>;

  constructor(
    private readonly status: CoopStatus,
    private readonly onPause: (on: boolean) => void,
  ) {
    status.show('Co-op: connecting…');
    this.firstRun = new Promise((resolve) => {
      this.resolveFirst = resolve;
    });
    this.link = new CoopLink({
      onSeat: (seat) => {
        this.seatNumber = seat;
        status.show(
          `Co-op: you are player ${seat}. Waiting for the other player: on their Mac, open the Network address "npm run dev -- --host" printed, with ?coop=on`,
        );
      },
      onRun: (run) => this.begin(run),
      onMessage: (message) => {
        switch (message.type) {
          case 'input':
            this.lockstep?.receive(this.partner, message.tick, message.input);
            break;
          case 'print':
            this.lockstep?.printRemote(message.tick, message.print);
            break;
          case 'pause':
            this.onPause(message.on);
            break;
        }
      },
      onLeft: () => {
        this.trouble = 'The other player left. When their page opens again, a new run starts.';
        status.show(this.trouble, true);
      },
      onFull: () => status.show('Co-op is full: two players are already in.', true),
    });
  }

  /** This machine's player. */
  get seat(): PlayerId {
    return this.seatNumber;
  }

  /** The other machine's player. */
  get partner(): PlayerId {
    return this.seatNumber === 1 ? 2 : 1;
  }

  /** A run the relay dealt since the last call: both machines start it now. */
  takeRun(): CoopRun | undefined {
    const run = this.pendingRun;
    this.pendingRun = undefined;
    return run;
  }

  /** Asks for a new run for both (Restart, Title). */
  restart(): void {
    this.link.restart();
  }

  /** Tells the other machine you paused or resumed, so it does too. */
  pause(on: boolean): void {
    this.link.send({ type: 'pause', on });
  }

  /**
   * Runs the ticks the frame's time allows (`steps`), as far as both
   * machines' inputs are in. This machine's command and queued actions go out
   * for `INPUT_DELAY` ticks on; the actions leave `queued` only when a tick
   * runs. Returns the ticks run.
   */
  step(
    simulation: Simulation,
    steps: number,
    command: VehicleCommand,
    queued: SimDebugAction[],
    nowMs: number,
  ): number {
    const lockstep = this.lockstep;
    if (lockstep === undefined || this.pendingRun !== undefined) {
      return 0;
    }
    this.budget = Math.min(this.budget + steps, MAX_CATCH_UP);
    let ran = 0;
    while (this.budget > 0 && lockstep.ready()) {
      const actions: WireAction[] =
        ran === 0 ? queued.splice(0).flatMap((action) => encodeAction(action) ?? []) : [];
      const input = { command: encodeCommand(command), actions };
      const tick = lockstep.schedule(input);
      this.link.send({ type: 'input', tick, input });
      const inputs = lockstep.take();
      simulation.tick(inputs.commands, inputs.actions);
      if (lockstep.tick % PRINT_EVERY === 0) {
        const print = worldPrint(simulation.world.all());
        lockstep.printLocal(lockstep.tick, print);
        this.link.send({ type: 'print', tick: lockstep.tick, print });
      }
      this.budget--;
      ran++;
    }
    this.showState(lockstep, ran > 0 || steps === 0, nowMs);
    return ran;
  }

  /** Not ticking (paused, a menu): nothing is owed, so nothing is waited for. */
  idle(nowMs: number): void {
    this.lastTickMs = nowMs;
    this.budget = 0;
  }

  private begin(run: CoopRun): void {
    this.lockstep = new Lockstep(this.seatNumber, COOP_SEATS, INPUT_DELAY);
    this.budget = 0;
    this.trouble = undefined;
    this.status.show(undefined);
    if (this.resolveFirst !== undefined) {
      this.resolveFirst(run);
      this.resolveFirst = undefined;
    } else {
      this.pendingRun = run;
    }
  }

  private showState(lockstep: Lockstep, moving: boolean, nowMs: number): void {
    if (moving) {
      this.lastTickMs = nowMs;
    }
    const drifted = lockstep.outOfSync;
    if (drifted !== undefined) {
      this.status.show(
        `Out of sync since tick ${drifted}: the two games differ. Restart the run (P, Restart).`,
        true,
      );
    } else if (this.trouble !== undefined) {
      this.status.show(this.trouble, true);
    } else if (nowMs - this.lastTickMs > SAY_WAITING_MS) {
      this.status.show('Waiting for the other player…');
    } else {
      this.status.show(undefined);
    }
  }
}
