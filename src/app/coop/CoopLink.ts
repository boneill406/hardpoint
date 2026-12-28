import type { TickInput } from './Lockstep';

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
 * through the dev server's relay (`tools/coopRelay`), over Vite's own
 * websocket. Each message carries its run's number, so one left over from a
 * run just restarted is dropped.
 */
export class CoopLink {
  private run = 0;

  /** Co-op needs the dev server (`npm run dev -- --host`); a production build has no relay. */
  static available(): boolean {
    return import.meta.hot !== undefined;
  }

  constructor(handlers: CoopHandlers) {
    const hot = import.meta.hot;
    if (hot === undefined) {
      throw new Error('Co-op needs the dev server');
    }
    hot.on('hp:coop:seat', ({ seat, phase }: { seat: number; phase: CoopPhase }) =>
      handlers.onSeat(seat, phase),
    );
    hot.on('hp:coop:lobby', (state: LobbyState) => handlers.onLobby(state));
    hot.on('hp:coop:launch', ({ query }: { query: string }) => handlers.onLaunch(query));
    hot.on('hp:coop:run', (run: CoopRun) => {
      this.run = run.run;
      handlers.onRun(run);
    });
    hot.on('hp:coop:msg', (data: { run: number; message: CoopMessage }) => {
      if (data.run === this.run) {
        handlers.onMessage(data.message);
      }
    });
    hot.on('hp:coop:left', () => handlers.onLeft());
    hot.on('hp:coop:full', () => handlers.onFull());
    hot.send('hp:coop:join', { key: tabKey(), query: window.location.search });
  }

  send(message: CoopMessage): void {
    import.meta.hot?.send('hp:coop:msg', { run: this.run, message });
  }

  /** Lobby, player 2: ready or not. */
  ready(on: boolean): void {
    import.meta.hot?.send('hp:coop:ready', { on });
  }

  /** Lobby, player 1: the match chosen, as the query to load and in words for player 2. */
  setup(query: string, label: string): void {
    import.meta.hot?.send('hp:coop:setup', { query, label });
  }

  /** Lobby, player 1: Start (the relay waits for player 2 to be ready). */
  launch(): void {
    import.meta.hot?.send('hp:coop:launch', {});
  }

  /** End the match: both pages back to the lobby. */
  toLobby(): void {
    import.meta.hot?.send('hp:coop:lobby', {});
  }

  /** Asks the relay for a new run; both pages restart when it deals one. */
  restart(): void {
    import.meta.hot?.send('hp:coop:restart', {});
  }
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
