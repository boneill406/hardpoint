import type { Plugin, WebSocketClient } from 'vite';
import type { LobbyState } from '../src/app/coop/CoopLink';

/**
 * Co-op over a home network (ADR-0010): the dev server pairs the first two
 * pages that open the game with `?coop=on` and passes their messages to each
 * other over the websocket Vite already keeps open for hot reload, so no
 * server of our own and no dependency. Dev only: `npm run dev -- --host`, then
 * the other Mac opens the address it prints.
 *
 * Two phases (menus plan D6). The **lobby**: both pages show it; player 1
 * chooses the match (`hp:coop:setup`), player 2 says ready, and player 1's
 * Start (`hp:coop:launch`, only with player 2 ready) sends both pages the
 * match's query to reload with. The **match**: a page that joins with that
 * query is in it, one with any other is told to reload with it; once both
 * are in, the relay deals a run (number and seed), so both games start alike,
 * and again on each Restart. Either page's `hp:coop:lobby` ends the match:
 * both go back to the lobby, not ready.
 *
 * Each tab joins with a key it keeps across reloads (`CoopLink`), so a page
 * reloaded (the dev panel's "Apply & reload", or Settings) takes its own seat
 * back, even before its old connection has closed.
 */
export function coopRelay(): Plugin {
  return {
    name: 'hardpoint-coop-relay',
    apply: 'serve',
    configureServer(server) {
      const seats: (WebSocketClient | undefined)[] = [undefined, undefined];
      /** Whose each seat is, kept after they leave, so a reloaded page gets its own back. */
      const keys: (string | undefined)[] = [undefined, undefined];
      const ready = [false, false];
      /** In the match: which seats' pages have loaded it. */
      const inMatch = [false, false];
      let phase: 'lobby' | 'match' = 'lobby';
      let match: { query: string; label: string } | undefined;
      let run = 0;
      const log = (text: string): void => server.config.logger.info(`co-op: ${text}`);
      const seatOf = (client: WebSocketClient): number =>
        seats.findIndex((seat) => seat?.socket === client.socket);
      const lobbyState = (): LobbyState => ({
        players: seats.map((seat, i) => ({
          present: seat !== undefined,
          ready: ready[i] ?? false,
        })),
        match: match?.label,
      });
      const showLobby = (): void => {
        const state = lobbyState();
        seats.forEach((seat) => seat?.send('hp:coop:lobby', state));
      };
      const startRun = (): void => {
        if (phase !== 'match' || seats.some((seat, i) => seat === undefined || !inMatch[i])) {
          return;
        }
        run++;
        const seed = Math.floor(Math.random() * 2 ** 31);
        seats.forEach((seat) => seat?.send('hp:coop:run', { run, seed }));
        log(`run ${run}, seed ${seed}`);
      };
      /** A page in the match phase: in it if it loaded the match's query, else told to load it. */
      const enterMatch = (seatIndex: number, query: string): void => {
        if (match !== undefined && sameQuery(query, match.query)) {
          inMatch[seatIndex] = true;
          startRun();
        } else {
          inMatch[seatIndex] = false;
          seats[seatIndex]?.send('hp:coop:launch', { query: match?.query ?? '' });
        }
      };
      server.ws.on(
        'hp:coop:join',
        (data: { key?: unknown; query?: unknown }, client: WebSocketClient) => {
          if (seatOf(client) >= 0) {
            return;
          }
          const key = typeof data?.key === 'string' ? data.key : undefined;
          const own = key === undefined ? -1 : keys.indexOf(key);
          // Its own seat (taken over if its old page hasn't let go yet), else an empty one,
          // one nobody has held first.
          const unclaimed = seats.findIndex(
            (seat, i) => seat === undefined && keys[i] === undefined,
          );
          const empty = seats.findIndex((seat) => seat === undefined);
          const seatIndex = own >= 0 ? own : unclaimed >= 0 ? unclaimed : empty;
          if (seatIndex < 0) {
            client.send('hp:coop:full', {});
            return;
          }
          if (seats[seatIndex] !== undefined) {
            log(`player ${seatIndex + 1} reloaded`);
          }
          seats[seatIndex] = client;
          keys[seatIndex] = key;
          inMatch[seatIndex] = false;
          client.send('hp:coop:seat', { seat: seatIndex + 1, phase });
          log(`player ${seatIndex + 1} joined`);
          client.socket.on('close', () => {
            if (seats[seatIndex]?.socket !== client.socket) {
              return;
            }
            seats[seatIndex] = undefined;
            inMatch[seatIndex] = false;
            ready[seatIndex] = false;
            log(`player ${seatIndex + 1} left`);
            if (phase === 'lobby') {
              showLobby();
            } else {
              seats[1 - seatIndex]?.send('hp:coop:left', {});
            }
          });
          if (phase === 'lobby') {
            showLobby();
          } else {
            enterMatch(seatIndex, typeof data?.query === 'string' ? data.query : '');
          }
        },
      );
      server.ws.on('hp:coop:ready', (data: { on?: unknown }, client: WebSocketClient) => {
        const seat = seatOf(client);
        if (seat >= 0 && phase === 'lobby') {
          ready[seat] = data?.on === true;
          showLobby();
        }
      });
      server.ws.on(
        'hp:coop:setup',
        (data: { query?: unknown; label?: unknown }, client: WebSocketClient) => {
          if (seatOf(client) !== 0 || phase !== 'lobby') {
            return;
          }
          if (typeof data?.query === 'string' && typeof data.label === 'string') {
            match = { query: data.query, label: data.label };
            showLobby();
          }
        },
      );
      // Player 1's Start: with player 2 in and ready, both pages load the match.
      server.ws.on('hp:coop:launch', (_data: unknown, client: WebSocketClient) => {
        if (seatOf(client) !== 0 || phase !== 'lobby' || match === undefined) {
          return;
        }
        if (seats[1] === undefined || ready[1] !== true) {
          return;
        }
        phase = 'match';
        inMatch.fill(false);
        const { query } = match;
        seats.forEach((seat) => seat?.send('hp:coop:launch', { query }));
        log(`match: ${match.label}`);
      });
      server.ws.on('hp:coop:lobby', (_data: unknown, client: WebSocketClient) => {
        if (seatOf(client) < 0 || phase !== 'match') {
          return;
        }
        phase = 'lobby';
        ready.fill(false);
        inMatch.fill(false);
        showLobby();
        log('back to the lobby');
      });
      server.ws.on('hp:coop:restart', (_data: unknown, client: WebSocketClient) => {
        if (seatOf(client) >= 0) {
          startRun();
        }
      });
      server.ws.on('hp:coop:msg', (data: unknown, client: WebSocketClient) => {
        const seat = seatOf(client);
        if (seat >= 0) {
          seats[1 - seat]?.send('hp:coop:msg', data as Record<string, unknown>);
        }
      });
    },
  };
}

/** Two URL queries alike, with or without their "?". */
function sameQuery(a: string, b: string): boolean {
  return a.replace(/^\?/, '') === b.replace(/^\?/, '');
}
