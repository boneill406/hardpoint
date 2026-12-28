import type { Plugin, WebSocketClient } from 'vite';
import { RELAY_EVENTS, RelayRoom, type RelayClient } from './relay/RelayRoom';

/**
 * Co-op over a home network (ADR-0010): the dev server pairs the first two
 * pages that open the game with `?coop=on` and passes their messages to each
 * other over the websocket Vite already keeps open for hot reload, so no
 * server of our own and no dependency. Dev only: `npm run dev -- --host`, then
 * the other Mac opens the address it prints.
 *
 * The rules are `RelayRoom`'s (hosting plan step 1), shared with the hosted
 * relay; this only connects Vite's websocket to one room.
 */
export function coopRelay(): Plugin {
  return {
    name: 'hardpoint-coop-relay',
    apply: 'serve',
    configureServer(server) {
      const room = new RelayRoom({ log: (text) => server.config.logger.info(`co-op: ${text}`) });
      // Vite hands each event a fresh client object; its socket is what stays the same.
      const clients = new WeakMap<object, RelayClient>();
      const clientOf = (client: WebSocketClient): RelayClient => {
        const known = clients.get(client.socket);
        if (known !== undefined) {
          return known;
        }
        const made: RelayClient = { send: (event, data) => client.send(event, data) };
        clients.set(client.socket, made);
        client.socket.on('close', () => room.leave(made));
        return made;
      };
      for (const event of RELAY_EVENTS) {
        server.ws.on(event, (data: unknown, client: WebSocketClient) =>
          room.receive(clientOf(client), event, data),
        );
      }
    },
  };
}
