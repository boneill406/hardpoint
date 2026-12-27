import type { SimDebugAction } from '../../sim/core/SimDebugAction';
import type { PlayerId, VehicleCommand } from '../../sim/vehicles/VehicleCommand';
import { IDLE_COMMAND } from '../../sim/vehicles/VehicleCommand';
import { decodeAction, decodeCommand, type WireAction, type WireCommand } from './wire';

/** One player's input for one tick: their command and any playtest-panel presses. */
export interface TickInput {
  readonly command: WireCommand;
  readonly actions: readonly WireAction[];
}

/** What a tick runs on: every player's command, and every player's actions in seat order. */
export interface TickInputs {
  readonly commands: Map<PlayerId, VehicleCommand>;
  readonly actions: SimDebugAction[];
}

/**
 * Lockstep co-op (ADR-0010): both machines run the same simulation, so a tick
 * may run only once every player's input for it is in. Each machine's input
 * for tick t is sent `delay` ticks ahead, while it runs tick t − delay; the
 * first `delay` ticks run idle for everyone. A machine can then run at most
 * `delay` ticks ahead of the other, and waits (draws, but doesn't tick)
 * rather than guess.
 *
 * Every `checkEvery` ticks each side fingerprints its world; a fingerprint
 * that differs from the other side's for the same tick means the two games
 * have drifted apart (`outOfSync`), which should never happen.
 */
export class Lockstep {
  private next = 0;
  private readonly inputs = new Map<number, Map<PlayerId, TickInput>>();
  private readonly localPrints = new Map<number, string>();
  private readonly remotePrints = new Map<number, string>();
  private drifted: number | undefined;

  constructor(
    /** This machine's player. */
    readonly seat: PlayerId,
    /** Every player, in the order their actions apply. */
    readonly seats: readonly PlayerId[],
    readonly delay: number,
  ) {}

  /** The next tick to run. */
  get tick(): number {
    return this.next;
  }

  /** The first tick whose fingerprints differed, or undefined while the games agree. */
  get outOfSync(): number | undefined {
    return this.drifted;
  }

  /** Whether the next tick has every player's input. */
  ready(): boolean {
    if (this.next < this.delay) {
      return true;
    }
    const got = this.inputs.get(this.next);
    return got !== undefined && this.seats.every((seat) => got.has(seat));
  }

  /** How many ticks in a row, from the next, have every player's input (host mode's guest). */
  readyAhead(): number {
    let count = 0;
    for (;;) {
      const got = this.inputs.get(this.next + count);
      if (got === undefined || !this.seats.every((seat) => got.has(seat))) {
        return count;
      }
      count++;
    }
  }

  /** Files this machine's input for `delay` ticks on; returns the tick, to send with it. */
  schedule(input: TickInput): number {
    const tick = this.next + this.delay;
    this.put(tick, this.seat, input);
    return tick;
  }

  /** The other player's input for `tick`, as it arrives. */
  receive(seat: PlayerId, tick: number, input: TickInput): void {
    if (tick >= this.next) {
      this.put(tick, seat, input);
    }
  }

  /** The next tick's inputs; moves on to the one after. Call only when `ready`. */
  take(): TickInputs {
    const got = this.inputs.get(this.next);
    this.inputs.delete(this.next);
    this.next++;
    const commands = new Map<PlayerId, VehicleCommand>();
    const actions: SimDebugAction[] = [];
    for (const seat of this.seats) {
      const input = got?.get(seat);
      commands.set(seat, input === undefined ? IDLE_COMMAND : decodeCommand(input.command));
      for (const wire of input?.actions ?? []) {
        const action = decodeAction(wire);
        if (action !== undefined) {
          actions.push(action);
        }
      }
    }
    return { commands, actions };
  }

  /** This machine's fingerprint of its world after `tick`. */
  printLocal(tick: number, print: string): void {
    this.localPrints.set(tick, print);
    this.compare(tick);
  }

  /** The other machine's fingerprint after `tick`. */
  printRemote(tick: number, print: string): void {
    this.remotePrints.set(tick, print);
    this.compare(tick);
  }

  private compare(tick: number): void {
    const local = this.localPrints.get(tick);
    const remote = this.remotePrints.get(tick);
    if (local === undefined || remote === undefined) {
      return;
    }
    this.localPrints.delete(tick);
    this.remotePrints.delete(tick);
    if (local !== remote && this.drifted === undefined) {
      this.drifted = tick;
    }
  }

  private put(tick: number, seat: PlayerId, input: TickInput): void {
    let got = this.inputs.get(tick);
    if (got === undefined) {
      got = new Map();
      this.inputs.set(tick, got);
    }
    got.set(seat, input);
  }
}
