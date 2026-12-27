import type { Plugin, WebSocketClient } from 'vite';

/**
 * Co-op over a home network (ADR-0010): the dev server pairs the first two
 * pages that open the game with `?coop=on` and passes their messages to each
 * other over the websocket Vite already keeps open for hot reload, so no
 * server of our own and no dependency. It also deals each run's seed, so both
 * games start alike. Dev only: `npm run dev -- --host`, then the other Mac
 * opens the address it prints.
 *
 * Each tab joins with a key it keeps across reloads (`CoopLink`), so a page
 * reloaded (the dev panel's "Apply & reload") takes its own seat back, even
 * before its old connection has closed, and both start a new run.
 */
export function coopRelay(): Plugin {
  return {
    name: 'hardpoint-coop-relay',
    apply: 'serve',
    configureServer(server) {
      const seats: (WebSocketClient | undefined)[] = [undefined, undefined];
      /** Whose each seat is, kept after they leave, so a reloaded page gets its own back. */
      const keys: (string | undefined)[] = [undefined, undefined];
      let run = 0;
      const seatOf = (client: WebSocketClient): number =>
        seats.findIndex((seat) => seat?.socket === client.socket);
      const startRun = (): void => {
        if (seats.some((seat) => seat === undefined)) {
          return;
        }
        run++;
        const seed = Math.floor(Math.random() * 2 ** 31);
        seats.forEach((seat) => seat?.send('hp:coop:run', { run, seed }));
        server.config.logger.info(`co-op: run ${run}, seed ${seed}`);
      };
      server.ws.on('hp:coop:join', (data: { key?: unknown }, client: WebSocketClient) => {
        if (seatOf(client) >= 0) {
          return;
        }
        const key = typeof data?.key === 'string' ? data.key : undefined;
        const own = key === undefined ? -1 : keys.indexOf(key);
        // Its own seat (taken over if its old page hasn't let go yet), else an empty one,
        // one nobody has held first.
        const unclaimed = seats.findIndex((seat, i) => seat === undefined && keys[i] === undefined);
        const empty = seats.findIndex((seat) => seat === undefined);
        const seatIndex = own >= 0 ? own : unclaimed >= 0 ? unclaimed : empty;
        if (seatIndex < 0) {
          client.send('hp:coop:full', {});
          return;
        }
        if (seats[seatIndex] !== undefined) {
          server.config.logger.info(`co-op: player ${seatIndex + 1} reloaded`);
        }
        seats[seatIndex] = client;
        keys[seatIndex] = key;
        client.send('hp:coop:seat', { seat: seatIndex + 1 });
        server.config.logger.info(`co-op: player ${seatIndex + 1} joined`);
        client.socket.on('close', () => {
          if (seats[seatIndex]?.socket !== client.socket) {
            return;
          }
          seats[seatIndex] = undefined;
          seats[1 - seatIndex]?.send('hp:coop:left', {});
          server.config.logger.info(`co-op: player ${seatIndex + 1} left`);
        });
        startRun();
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
