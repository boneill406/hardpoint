import type { PlayerId } from '../../sim/vehicles/VehicleCommand';
import { thisBuild, type BuildStamp } from './buildStamp';
import { checkMessage } from './checkMessage';
import type { BuildAge, LobbyState } from './LobbyState';
import type { CoopTransport } from './CoopTransport';
import { HmrTransport } from './HmrTransport';
import { relayBase, roomSocketUrl } from './hostedRooms';
import type { TickInput } from './Lockstep';
import { SocketTransport } from './SocketTransport';

/** The two players, in seat order (the relay seats the first page to join as 1). */
export const COOP_SEATS: readonly PlayerId[] = [1, 2];

/** Where the relay is: both pages in the lobby, or a match being played (menus plan D6). */
export type CoopPhase = 'lobby' | 'match';

/** What one co-op page tells the other. */
export type CoopMessage =
  | { readonly type: 'input'; readonly tick: number; readonly input: TickInput }
  | { readonly type: 'print'; readonly tick: number; readonly print: string }
  | { readonly type: 'pause'; readonly on: boolean }
  /** Host mode: the ticks the host ran, each with both players' inputs (seat order). */
  | {
      readonly type: 'ticks';
      readonly from: number;
      readonly inputs: readonly (readonly TickInput[])[];
    }
  /** Each page's way of playing, at the start of a run, so a mismatch is told. */
  | {
      readonly type: 'hello';
      readonly net: CoopNet;
      /** The options that change the game itself; both pages need the same. */
      readonly rules: Readonly<Record<string, string>>;
    };

/**
 * How the two pages keep one game (ADR-0010, ADR-0011): `lockstep`, each
 * ticks only with both inputs in; `host`, player 1's page ticks on its own and
 * sends player 2's page what it ran.
 */
export type CoopNet = 'lockstep' | 'host';

/** A run both pages start together: the relay deals its number and seed. */
export interface CoopRun {
  readonly run: number;
  readonly seed: number;
}

export interface CoopHandlers {
  readonly onSeat: (seat: number, phase: CoopPhase) => void;
  /** The lobby as it stands now: sent on every change, and when a match ends. */
  readonly onLobby: (state: LobbyState) => void;
  /** Load this query: the match player 1 started, or the one under way when this page joined. */
  readonly onLaunch: (query: string) => void;
  readonly onRun: (run: CoopRun) => void;
  readonly onMessage: (message: CoopMessage) => void;
  readonly onLeft: () => void;
  readonly onFull: () => void;
  /** The relay won't seat this page with its partner: their builds differ, and `yours` says which is older. */
  readonly onVersion: (yours: BuildAge) => void;
  /** The hosted relay closed this page's connection for good: the room closed, or a limit was broken. */
  readonly onClosed: (reason: string) => void;
  /** This page's connection dropped; it is reconnecting (`SocketTransport`). */
  readonly onDown: () => void;
  /** Reconnected into the run under way (T-279); `partner`: whether the other page is there too. */
  readonly onResumed: (partner: boolean) => void;
  /** The other page, whose connection had dropped, is back in the run. */
  readonly onBack: () => void;
}

/** Round trips to the relay (ms): this page's, and its partner's once it has reported one (hosting plan step 6). */
export interface CoopPing {
  readonly you: number;
  readonly partner: number | undefined;
}

/** A message on its way, as `CoopLink` sends it: numbered, with what this page has had from the other. */
interface Numbered {
  readonly seq: number;
  readonly message: CoopMessage;
}

/**
 * This page's end of co-op (ADR-0010): messages to and from the other page
 * through the relay, over a `CoopTransport`: the dev server's (`tools/coopRelay`,
 * on Vite's own websocket), or a room on the hosted one at `VITE_RELAY_URL` (hosting plan).
 * Each message carries its run's number, so one left over from a run just
 * restarted is dropped.
 *
 * Messages are numbered within a run (`seq`), and each carries the last number
 * this page has had from the other (`ack`). Until the other has it, a message
 * is kept; when a dropped connection comes back in the same run (the relay's
 * `hp:coop:resume`, or `hp:coop:back` for the page that stayed), each page
 * sends again what the other hasn't had, so the run carries on where it was
 * (T-279). A message out of order (one after a lost one) or already had is
 * dropped: the one before it comes again.
 */
export class CoopLink {
  private run = 0;
  private seat = 0;
  /** The last round trips timed (hosted relay only: the dev server's socket has no heartbeat). */
  private pingNow: CoopPing | undefined;
  private pingChanged = false;
  private droppedCount = 0;
  /** The number of this page's last message this run. */
  private sentSeq = 0;
  /** The number of the other page's last message this page has had, in order. */
  private heardSeq = 0;
  /** This page's messages the other hasn't said it has had, oldest first. */
  private unacked: Numbered[] = [];

  /** Whether there is a relay to reach: the dev server's, or a hosted one built in. */
  static available(): boolean {
    return HmrTransport.available() || relayBase() !== undefined;
  }

  /** Whether co-op here goes through the hosted relay, by room code (hosting plan step 4), not the dev server's one room. */
  static hosted(): boolean {
    return !HmrTransport.available() && relayBase() !== undefined;
  }

  constructor(
    handlers: CoopHandlers,
    private readonly transport: CoopTransport = coopTransport(undefined),
    /** What this page joins with: its tab's key and the query it loaded (tests give their own). */
    page: () => { readonly key: string; readonly query: string } = thisPage,
    /** Which build this page runs, so the relay seats it only with the same (hosting plan step 5). */
    build: BuildStamp = thisBuild(),
  ) {
    const on = <T>(event: string, handle: (data: T) => void): void =>
      transport.on(event, (data) => handle(data as T));
    on<{ seat: number; phase: CoopPhase }>('hp:coop:seat', ({ seat, phase }) => {
      this.seat = seat;
      handlers.onSeat(seat, phase);
    });
    on<LobbyState>('hp:coop:lobby', (state) => handlers.onLobby(state));
    on<{ query: string }>('hp:coop:launch', ({ query }) => handlers.onLaunch(query));
    on<CoopRun>('hp:coop:run', (run) => {
      this.run = run.run;
      this.sentSeq = 0;
      this.heardSeq = 0;
      this.unacked = [];
      handlers.onRun(run);
    });
    on<Readonly<Record<string, unknown>> | null>('hp:coop:msg', (data) => {
      if (data?.run === this.run) {
        this.heard(data, handlers);
      }
    });
    on<{ partner?: unknown }>('hp:coop:resume', (data) => {
      this.resend();
      handlers.onResumed(data?.partner === true);
    });
    on('hp:coop:back', () => {
      this.resend();
      handlers.onBack();
    });
    on('hp:coop:down', () => handlers.onDown());
    on('hp:coop:left', () => handlers.onLeft());
    on<{ you?: unknown; partner?: unknown }>('hp:coop:latency', (data) => {
      if (typeof data?.you === 'number') {
        const partner = typeof data.partner === 'number' ? data.partner : undefined;
        this.pingNow = { you: data.you, partner };
        this.pingChanged = true;
      }
    });
    on('hp:coop:full', () => handlers.onFull());
    on<{ yours?: unknown }>('hp:coop:version', (data) =>
      handlers.onVersion(isBuildAge(data?.yours) ? data.yours : 'different'),
    );
    on<{ reason?: unknown }>('hp:coop:closed', (data) =>
      handlers.onClosed(typeof data?.reason === 'string' ? data.reason : ''),
    );
    // Again on each reconnection: the relay gives this tab its seat back by its key.
    // With the run this page is in, so one whose connection dropped carries on in it.
    transport.connect(() =>
      transport.send('hp:coop:join', {
        ...page(),
        run: this.run,
        build: build.id,
        built: build.at,
      }),
    );
  }

  /** A message of this run from the other page: its ack first, then the message, if it is the next. */
  private heard(data: Readonly<Record<string, unknown>>, handlers: CoopHandlers): void {
    if (isCount(data.ack)) {
      const ack = data.ack;
      this.unacked = this.unacked.filter((kept) => kept.seq > ack);
    }
    if (data.message === undefined || data.seq !== this.heardSeq + 1) {
      return; // only an ack, or out of order, or had already
    }
    // From the other machine: checked before the game sees it (`checkMessage`).
    const partner: PlayerId = this.seat === 1 ? 2 : 1;
    const message = checkMessage(data.message, COOP_SEATS, partner);
    this.heardSeq++;
    if (message === undefined) {
      this.dropped(data.message);
    } else {
      handlers.onMessage(message);
    }
  }

  /** Back together after a drop: says what this page has had, and sends again what the other hasn't. */
  private resend(): void {
    this.transport.send('hp:coop:msg', { run: this.run, ack: this.heardSeq });
    for (const kept of this.unacked) {
      this.post(kept);
    }
  }

  private post(numbered: Numbered): void {
    this.transport.send('hp:coop:msg', {
      run: this.run,
      seq: numbered.seq,
      ack: this.heardSeq,
      message: numbered.message,
    });
  }

  /** A message that failed its check: said in the console (the first few), so a real one wrongly dropped shows. */
  private dropped(message: unknown): void {
    this.droppedCount++;
    if (this.droppedCount <= 5) {
      const type =
        typeof message === 'object' && message !== null && 'type' in message ? message.type : '?';
      console.warn(
        `co-op: dropped a message from the other page that failed its check (${String(type)})`,
      );
    }
  }

  send(message: CoopMessage): void {
    this.sentSeq++;
    const numbered: Numbered = { seq: this.sentSeq, message };
    this.unacked.push(numbered);
    this.post(numbered);
  }

  /** The round trips last timed, if they changed since the last call: the lobby shows them. */
  takePing(): CoopPing | undefined {
    const changed = this.pingChanged;
    this.pingChanged = false;
    return changed ? this.pingNow : undefined;
  }

  /** The round trips last timed, if any. */
  get ping(): CoopPing | undefined {
    return this.pingNow;
  }

  /** How many of this page's messages wait for the other to have them (tests, and a check on growth). */
  get waiting(): number {
    return this.unacked.length;
  }

  /** Lobby, player 2: ready or not. */
  ready(on: boolean): void {
    this.transport.send('hp:coop:ready', { on });
  }

  /** Lobby, player 1: the match chosen, as the query to load and in words for player 2. */
  setup(query: string, label: string): void {
    this.transport.send('hp:coop:setup', { query, label });
  }

  /** Lobby, player 1: Start (the relay waits for player 2 to be ready). */
  launch(): void {
    this.transport.send('hp:coop:launch', {});
  }

  /** End the match: both pages back to the lobby. */
  toLobby(): void {
    this.transport.send('hp:coop:lobby', {});
  }

  /** Asks the relay for a new run; both pages restart when it deals one. */
  restart(): void {
    this.transport.send('hp:coop:restart', {});
  }
}

function isBuildAge(value: unknown): value is BuildAge {
  return value === 'newer' || value === 'older' || value === 'different';
}

/** A message number: a whole number, 0 or more. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** The dev server's relay when this page came from it, else room `room` on the hosted one. */
export function coopTransport(room: string | undefined): CoopTransport {
  if (HmrTransport.available()) {
    return new HmrTransport();
  }
  const base = relayBase();
  if (base === undefined || room === undefined) {
    throw new Error('Co-op needs the dev server, or a hosted relay and a room');
  }
  return new SocketTransport(roomSocketUrl(base, room, window.location.href));
}

/** This page as it joins: its tab's key and its query. */
function thisPage(): { key: string; query: string } {
  return { key: tabKey(), query: window.location.search };
}

/**
 * This tab's key, kept across reloads (sessionStorage is per tab), so the relay
 * gives a reloaded page its own seat back. Not `crypto.randomUUID`: the other
 * Mac opens the game over plain http, where browsers don't offer it.
 */
function tabKey(): string {
  const name = 'hardpoint.coopKey';
  const kept = sessionStorage.getItem(name);
  if (kept !== null) {
    return kept;
  }
  const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  sessionStorage.setItem(name, key);
  return key;
}
