import type { Plugin, WebSocketClient } from 'vite';

/**
 * Co-op over a home network (ADR-0010): the dev server pairs the first two
 * pages that open the game with `?coop=on` and passes their messages to each
 * other over the websocket Vite already keeps open for hot reload, so no
 * server of our own and no dependency. It also deals each run's seed, so both
 * games start alike. Dev only: `npm run dev -- --host`, then the other Mac
 * opens the address it prints.
 */
export function coopRelay(): Plugin {
  return {
    name: 'hardpoint-coop-relay',
    apply: 'serve',
    configureServer(server) {
      const seats: (WebSocketClient | undefined)[] = [undefined, undefined];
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
      server.ws.on('hp:coop:join', (_data: unknown, client: WebSocketClient) => {
        if (seatOf(client) >= 0) {
          return;
        }
        const free = seats.findIndex((seat) => seat === undefined);
        if (free < 0) {
          client.send('hp:coop:full', {});
          return;
        }
        seats[free] = client;
        client.send('hp:coop:seat', { seat: free + 1 });
        server.config.logger.info(`co-op: player ${free + 1} joined`);
        client.socket.on('close', () => {
          if (seats[free]?.socket !== client.socket) {
            return;
          }
          seats[free] = undefined;
          seats[1 - free]?.send('hp:coop:left', {});
          server.config.logger.info(`co-op: player ${free + 1} left`);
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
