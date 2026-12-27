import type { TickInput } from './Lockstep';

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
  readonly onSeat: (seat: number) => void;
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
    hot.on('hp:coop:seat', ({ seat }: { seat: number }) => handlers.onSeat(seat));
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
    hot.send('hp:coop:join', { key: tabKey() });
  }

  send(message: CoopMessage): void {
    import.meta.hot?.send('hp:coop:msg', { run: this.run, message });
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
