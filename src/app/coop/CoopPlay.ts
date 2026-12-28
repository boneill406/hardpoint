import type { SimDebugAction } from '../../sim/core/SimDebugAction';
import type { Simulation } from '../../sim/core/Simulation';
import type { PlayerId, VehicleCommand } from '../../sim/vehicles/VehicleCommand';
import type { CoopStatus } from '../../ui/CoopStatus';
import { IDLE_COMMAND } from '../../sim/vehicles/VehicleCommand';
import {
  COOP_SEATS,
  CoopLink,
  coopTransport,
  type CoopNet,
  type CoopPhase,
  type CoopPing,
  type CoopRun,
} from './CoopLink';
import { buildMismatchText } from './buildStamp';
import type { LobbyState } from './LobbyState';
import { Lockstep, type TickInput } from './Lockstep';
import { encodeAction, encodeCommand, type WireAction, type WireCommand } from './wire';
import { worldPrint } from './worldPrint';

/** How many ticks ahead each machine's input is sent: 4 ticks, 67 ms, room for wifi's jitter. */
const INPUT_DELAY = 4;

/** At most this many ticks run in one frame to catch up after waiting for the other machine. */
const MAX_CATCH_UP = 6;

/** Every this many ticks (half a second) both machines compare fingerprints of their worlds. */
const PRINT_EVERY = 30;

/** Host mode: the guest runs at most this many ticks a frame, to catch up with the host. */
const GUEST_CATCH_UP = 10;

/** Host mode: the guest keeps this many of the host's ticks in hand, to ride out wifi's jitter. */
const GUEST_CUSHION = 2;

/** Waiting longer than this (ms) for the other machine's input says so on screen. */
const SAY_WAITING_MS = 600;

/**
 * Host mode: the other page silent this long (ms) counts as gone for now. The
 * host stops ticking, so the guest's tank isn't left standing in the fight
 * while its connection is lost (hold for both, T-279); the guest sends its
 * input only every `QUIET_SEND_MS`, enough to bring the host back if it was
 * only a hiccup, few enough not to pile up while it is away.
 */
const SILENT_MS = 1000;
const QUIET_SEND_MS = 500;

/** Waiting for a dropped page longer than this (s) offers the way out: pause, Lobby. */
const OFFER_LOBBY_S = 60;

/** Who is away: this page's connection, or the other page's. */
type Away = 'self' | 'partner';

/**
 * The input as the other machine will read it. JSON loses the sign of zero,
 * so this machine's own input goes through it too, or a −0 here and a 0 there
 * could set the two games apart.
 */
function onWire(input: TickInput): TickInput {
  return JSON.parse(JSON.stringify(input)) as TickInput;
}

/**
 * This machine's side of a co-op run (ADR-0010): joins the relay, takes the
 * runs it deals (seed and number), and steps the simulation in lockstep with
 * the other machine. The app calls `step` instead of ticking the sim itself,
 * and restarts when `takeRun` hands it a new run. Before a match, the lobby
 * (menus plan D6): `takeLobby` hands the app each change to show, and the
 * relay's launch reloads the page into the match (`onLaunch`).
 *
 * In host mode (`?coop=host`, ADR-0011) player 1's page is the host: it ticks
 * as its own clock allows, never waiting, with the guest's latest command, and
 * sends the guest each tick's inputs; the guest's page runs exactly those. So
 * a slow link makes the guest's game lag, not both stall.
 */
export class CoopPlay {
  private readonly link: CoopLink;
  private seatNumber: PlayerId = 0;
  private lockstep: Lockstep | undefined;
  private budget = 0;
  private pendingRun: CoopRun | undefined;
  private resolveSeat: ((seat: PlayerId) => void) | undefined;
  /** The lobby as the relay last sent it, until the app takes it (`takeLobby`). */
  private pendingLobby: LobbyState | undefined;
  private lobbyState: LobbyState | undefined;
  private phaseNow: CoopPhase | undefined;
  private lastTickMs = 0;
  private trouble: string | undefined;
  /** Host mode, on the host: the guest's latest command, and actions not yet run. */
  private guestCommand: WireCommand = encodeCommand(IDLE_COMMAND);
  private guestActions: WireAction[] = [];
  /** Host mode, on the host: the guest's page is playing this run (its first input came). */
  private guestReady = false;
  /** A connection dropped mid-run: who, and since when (ms; set on the next step). */
  private away: Away | undefined;
  private awaySinceMs: number | undefined;
  /** Host mode: something came from the other page since the last step, and when it last did (ms). */
  private heardPartner = false;
  private lastHeardMs = 0;
  /** Host mode, the guest: whether the host has sent any ticks this run, and when this page last sent (ms). */
  private hostStarted = false;
  private lastSentMs = 0;
  /** This page's seat, once the relay has given it one. */
  readonly seated: Promise<PlayerId>;

  constructor(
    private readonly status: CoopStatus,
    private readonly onPause: (on: boolean) => void,
    /** How the two pages keep one game: lockstep, or player 1 hosting. */
    readonly net: CoopNet = 'lockstep',
    /** This page's options that change the game itself (`coopRules`): the other page must match. */
    private readonly rules: Readonly<Record<string, string>> = {},
    /** The relay says load this query (the match started, or under way): the app reloads with it. */
    onLaunch: (query: string) => void = () => undefined,
    /** Hosted co-op: the room to join (`?room=`); none through the dev server. */
    room?: string,
  ) {
    status.show('Co-op: connecting…');
    this.seated = new Promise((resolve) => {
      this.resolveSeat = resolve;
    });
    this.link = new CoopLink(
      {
        onSeat: (seat, phase) => {
          this.seatNumber = seat;
          this.phaseNow = phase;
          // The lobby shows who is in; a match being joined says what it waits for.
          status.show(phase === 'lobby' ? undefined : 'Co-op: joining the match…');
          this.resolveSeat?.(seat);
          this.resolveSeat = undefined;
        },
        onLobby: (state) => {
          this.phaseNow = 'lobby';
          this.lobbyState = state;
          this.pendingLobby = state;
          this.trouble = undefined;
          status.show(undefined);
        },
        onLaunch: (query) => {
          this.phaseNow = 'match';
          onLaunch(query);
        },
        onRun: (run) => this.begin(run),
        onMessage: (message) => {
          this.heardPartner = true;
          switch (message.type) {
            case 'input':
              if (this.hosting) {
                this.guestReady = true;
                this.guestCommand = message.input.command;
                this.guestActions.push(...message.input.actions);
              } else {
                this.lockstep?.receive(this.partner, message.tick, message.input);
              }
              break;
            case 'ticks':
              this.hostStarted = true;
              message.inputs.forEach((inputs, index) =>
                inputs.forEach((input, seat) =>
                  this.lockstep?.receive(COOP_SEATS[seat] ?? 0, message.from + index, input),
                ),
              );
              break;
            case 'hello': {
              const differ = Object.keys({ ...this.rules, ...message.rules }).filter(
                (name) => this.rules[name] !== message.rules[name],
              );
              if (differ.length > 0) {
                this.trouble = `The two pages have different game options (${differ.join(', ')}): the games will drift apart. Set them the same on both (dev panel), then reload.`;
                status.show(this.trouble, true);
              }
              if (message.net !== net) {
                this.trouble = `The other page plays co-op as ${message.net}, this one as ${net}: open both with the same link (?coop=${net === 'host' ? 'host' : 'on'}).`;
                status.show(this.trouble, true);
              }
              break;
            }
            case 'print':
              this.lockstep?.printRemote(message.tick, message.print);
              break;
            case 'pause':
              this.onPause(message.on);
              break;
          }
        },
        onLeft: () => this.setAway('partner'),
        onDown: () => this.setAway('self'),
        onResumed: (partner) => this.setAway(partner ? undefined : 'partner'),
        onBack: () => this.setAway(undefined),
        onFull: () => status.show('Co-op is full: two players are already in.', true),
        onVersion: (yours) => {
          this.trouble = buildMismatchText(yours);
          status.show(this.trouble, true);
        },
        onClosed: (reason) => {
          this.trouble = `Co-op: the relay closed the connection (${reason || 'no reason given'}). From the main menu, Co-op → Host makes a new room.`;
          status.show(this.trouble, true);
        },
      },
      coopTransport(room),
    );
  }

  /** This machine's player. */
  get seat(): PlayerId {
    return this.seatNumber;
  }

  /** Host mode, player 1: this page runs the game and the other follows it. */
  get hosting(): boolean {
    return this.net === 'host' && this.seatNumber === 1;
  }

  /** Host mode, player 2: this page runs the ticks the host sends. */
  get following(): boolean {
    return this.net === 'host' && this.seatNumber !== 1;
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

  /** Lobby or match, as the relay last said; undefined before it has. */
  get phase(): CoopPhase | undefined {
    return this.phaseNow;
  }

  /** The lobby as it stands (players, ready, player 1's match), once the relay has sent it. */
  get lobby(): LobbyState | undefined {
    return this.lobbyState;
  }

  /** The round trips to the relay, if timed again since the last call (hosted co-op, hosting plan step 6). */
  takePing(): CoopPing | undefined {
    return this.link.takePing();
  }

  /** The round trips to the relay as last timed: this page's and its partner's. */
  get ping(): CoopPing | undefined {
    return this.link.ping;
  }

  /** The lobby, if it changed since the last call (or a match just ended): the app shows it. */
  takeLobby(): LobbyState | undefined {
    const state = this.pendingLobby;
    this.pendingLobby = undefined;
    return state;
  }

  /** Lobby, player 2: ready or not. */
  ready(on: boolean): void {
    this.link.ready(on);
  }

  /** Lobby, player 1: the match chosen (the query both load, and its words for player 2). */
  setup(query: string, label: string): void {
    this.link.setup(query, label);
  }

  /** Lobby, player 1: Start. */
  launch(): void {
    this.link.launch();
  }

  /** Ends the match for both: back to the lobby. */
  toLobby(): void {
    this.link.toLobby();
  }

  /** Asks for a new run for both (Restart). */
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
    if (this.away !== undefined) {
      // Hold for both (T-279): nothing runs or is sent until the dropped page is back.
      this.awaySinceMs ??= nowMs;
      this.budget = 0;
      this.lastTickMs = nowMs;
      this.status.show(this.awayText(nowMs), true);
      return 0;
    }
    if (this.heardPartner) {
      this.heardPartner = false;
      this.lastHeardMs = nowMs;
    }
    if (this.hosting) {
      return this.host(lockstep, simulation, steps, command, queued, nowMs);
    }
    if (this.following) {
      return this.follow(lockstep, simulation, steps, command, queued, nowMs);
    }
    this.budget = Math.min(this.budget + steps, MAX_CATCH_UP);
    let ran = 0;
    while (this.budget > 0 && lockstep.ready()) {
      const actions: WireAction[] =
        ran === 0 ? queued.splice(0).flatMap((action) => encodeAction(action) ?? []) : [];
      const input = onWire({ command: encodeCommand(command), actions });
      const tick = lockstep.schedule(input);
      this.link.send({ type: 'input', tick, input });
      this.run(lockstep, simulation);
      this.budget--;
      ran++;
    }
    this.showState(lockstep, ran > 0 || steps === 0, nowMs);
    return ran;
  }

  /** Host mode, the host: ticks as the clock allows, with the guest's latest input, and sends what it ran. */
  private host(
    lockstep: Lockstep,
    simulation: Simulation,
    steps: number,
    command: VehicleCommand,
    queued: SimDebugAction[],
    nowMs: number,
  ): number {
    // Not before the guest is playing too: a page still loading would come in far behind,
    // running ten ticks a frame to catch up (Liam's 9–15 fps at the start).
    if (!this.guestReady) {
      this.showState(lockstep, false, nowMs);
      return 0;
    }
    if (nowMs - this.lastHeardMs > SILENT_MS) {
      // The guest has gone quiet (its connection may have died without closing): wait for it.
      this.budget = 0;
      this.showState(lockstep, false, nowMs);
      return 0;
    }
    this.budget = Math.min(this.budget + steps, MAX_CATCH_UP);
    const from = lockstep.tick;
    const sent: TickInput[][] = [];
    while (this.budget > 0) {
      const first = sent.length === 0;
      const own = onWire({
        command: encodeCommand(command),
        actions: first ? queued.splice(0).flatMap((action) => encodeAction(action) ?? []) : [],
      });
      const guest: TickInput = {
        command: this.guestCommand,
        actions: first ? this.guestActions.splice(0) : [],
      };
      const tick = lockstep.schedule(own);
      lockstep.receive(this.partner, tick, guest);
      sent.push([own, guest]);
      this.run(lockstep, simulation);
      this.budget--;
    }
    if (sent.length > 0) {
      this.link.send({ type: 'ticks', from, inputs: sent });
    }
    this.showState(lockstep, true, nowMs);
    return sent.length;
  }

  /**
   * Host mode, the guest: sends its command every frame, and runs the ticks
   * the host sent, at the frame's pace, faster while more than a cushion is
   * waiting, so it never falls behind for long.
   */
  private follow(
    lockstep: Lockstep,
    simulation: Simulation,
    steps: number,
    command: VehicleCommand,
    queued: SimDebugAction[],
    nowMs: number,
  ): number {
    const quiet = this.hostStarted && nowMs - this.lastHeardMs > SILENT_MS;
    if (!quiet || nowMs - this.lastSentMs >= QUIET_SEND_MS) {
      const actions = queued.splice(0).flatMap((action) => encodeAction(action) ?? []);
      this.link.send({
        type: 'input',
        tick: lockstep.tick,
        input: { command: encodeCommand(command), actions },
      });
      this.lastSentMs = nowMs;
    }
    const waiting = lockstep.readyAhead();
    const extra = Math.max(0, waiting - steps - GUEST_CUSHION);
    const due = Math.min(waiting, steps + extra, GUEST_CATCH_UP);
    for (let i = 0; i < due; i++) {
      this.run(lockstep, simulation);
    }
    this.showState(lockstep, due > 0 || steps === 0, nowMs);
    return due;
  }

  /** Runs the next tick, fingerprinting the world every `PRINT_EVERY`. */
  private run(lockstep: Lockstep, simulation: Simulation): void {
    const inputs = lockstep.take();
    simulation.tick(inputs.commands, inputs.actions);
    if (lockstep.tick % PRINT_EVERY === 0) {
      const print = worldPrint(simulation.world.all());
      lockstep.printLocal(lockstep.tick, print);
      this.link.send({ type: 'print', tick: lockstep.tick, print });
    }
  }

  /** Not ticking (paused, a menu): nothing is owed, so nothing is waited for. */
  idle(nowMs: number): void {
    this.lastTickMs = nowMs;
    this.budget = 0;
  }

  private begin(run: CoopRun): void {
    this.lockstep = new Lockstep(
      this.seatNumber,
      COOP_SEATS,
      this.net === 'host' ? 0 : INPUT_DELAY,
    );
    this.budget = 0;
    this.guestCommand = encodeCommand(IDLE_COMMAND);
    this.guestActions = [];
    this.guestReady = false;
    this.hostStarted = false;
    this.heardPartner = false;
    this.away = undefined;
    this.awaySinceMs = undefined;
    this.link.send({ type: 'hello', net: this.net, rules: this.rules });
    this.trouble = undefined;
    this.status.show(undefined);
    this.phaseNow = 'match';
    this.pendingRun = run;
  }

  /** A connection dropped (or came back, `undefined`): the game holds until both are in. */
  private setAway(away: Away | undefined): void {
    if (this.lockstep === undefined) {
      // No run yet, nothing to hold: the relay starts one once both pages are in.
      if (away === 'self') {
        this.status.show('Co-op: connection lost, reconnecting…', true);
      } else if (away === 'partner') {
        this.status.show('The other player left. When their page opens again, the run starts.');
      }
      return;
    }
    this.away = away;
    this.awaySinceMs = undefined;
    if (away === undefined) {
      this.heardPartner = true; // count from now, not from before the drop
      this.status.show(undefined);
    } else {
      this.status.show(this.awayText(undefined), true);
    }
  }

  /** What the hold says: whose connection, how long, and after a minute, the way out. */
  private awayText(nowMs: number | undefined): string {
    const seconds =
      nowMs === undefined || this.awaySinceMs === undefined
        ? 0
        : Math.floor((nowMs - this.awaySinceMs) / 1000);
    const what =
      this.away === 'self'
        ? 'Connection lost: reconnecting'
        : 'The other player dropped out: waiting for them';
    const time = seconds > 0 ? ` (${seconds} s)` : '';
    const out =
      seconds >= OFFER_LOBBY_S
        ? ' Pause and pick Lobby to stop waiting.'
        : ' The run carries on when it is back.';
    return `${what}…${time}${out}`;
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
      this.status.show(
        this.following
          ? 'Waiting for the host…'
          : this.hosting && !this.guestReady
            ? 'Waiting for the other player to load…'
            : 'Waiting for the other player…',
      );
    } else {
      this.status.show(undefined);
    }
  }
}
