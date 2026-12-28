import type { PlayerId } from '../../sim/vehicles/VehicleCommand';
import { checkMessage } from './checkMessage';
import type { CoopTransport } from './CoopTransport';
import { HmrTransport } from './HmrTransport';
import type { TickInput } from './Lockstep';
import { SocketTransport } from './SocketTransport';

/** One seat as the lobby shows it. */
export interface LobbySeat {
  readonly present: boolean;
  readonly ready: boolean;
}

/** What both pages see of the lobby (menus plan D6): who is in, who is ready, player 1's match. */
export interface LobbyState {
  readonly players: readonly LobbySeat[];
  /** Player 1's match in words ("Campaign · Doors: open"), once chosen. */
  readonly match: string | undefined;
}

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
}

/**
 * This page's end of co-op (ADR-0010): messages to and from the other page
 * through the relay, over a `CoopTransport`: the dev server's (`tools/coopRelay`,
 * on Vite's own websocket), or a hosted one at `VITE_RELAY_URL` (hosting plan).
 * Each message carries its run's number, so one left over from a run just
 * restarted is dropped.
 */
export class CoopLink {
  private run = 0;
  private seat = 0;
  private droppedCount = 0;

  /** Whether there is a relay to reach: the dev server's, or a hosted one built in. */
  static available(): boolean {
    return HmrTransport.available() || relayUrl() !== undefined;
  }

  constructor(
    handlers: CoopHandlers,
    private readonly transport: CoopTransport = defaultTransport(),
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
      handlers.onRun(run);
    });
    on<{ run?: unknown; message?: unknown }>('hp:coop:msg', (data) => {
      // From the other machine: checked before the game sees it (`checkMessage`).
      const partner: PlayerId = this.seat === 1 ? 2 : 1;
      const message = checkMessage(data?.message, COOP_SEATS, partner);
      if (message === undefined) {
        this.dropped(data?.message);
      } else if (data?.run === this.run) {
        handlers.onMessage(message);
      }
    });
    on('hp:coop:left', () => handlers.onLeft());
    on('hp:coop:full', () => handlers.onFull());
    // Again on each reconnection: the relay gives this tab its seat back by its key.
    transport.connect(() =>
      transport.send('hp:coop:join', { key: tabKey(), query: window.location.search }),
    );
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
    this.transport.send('hp:coop:msg', { run: this.run, message });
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

/** The hosted relay's address, if the build was given one (`VITE_RELAY_URL`). */
function relayUrl(): string | undefined {
  const url: unknown = import.meta.env.VITE_RELAY_URL;
  return typeof url === 'string' && url !== '' ? url : undefined;
}

/** The dev server's relay when this page came from it, else the hosted one. */
function defaultTransport(): CoopTransport {
  if (HmrTransport.available()) {
    return new HmrTransport();
  }
  const url = relayUrl();
  if (url === undefined) {
    throw new Error('Co-op needs the dev server or a hosted relay');
  }
  return new SocketTransport(url);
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
