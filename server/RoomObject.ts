import { DurableObject } from 'cloudflare:workers';
import { decodeFrame, encodeFrame } from '../src/app/coop/relayFrame';
import { RelayRoom, type RelayClient } from '../tools/relay/RelayRoom';
import { RELAY_CLOSE, RELAY_LIMITS, take, type Window } from './relayRules';

/**
 * One co-op room on Cloudflare (hosting plan step 3): a Durable Object named
 * by its room code, holding the same `RelayRoom` the dev server runs. Pages
 * reach it by websocket; it exists only once `create` has been called for its
 * code, so a guessed code finds nothing. Plain `accept()` sockets, not
 * hibernation, so the room's state simply stays in memory while anyone is
 * in it (T-280); a room with no game messages for two hours is closed, and one
 * nobody has been in for ten minutes is forgotten.
 */
export class RoomObject extends DurableObject {
  private readonly room = new RelayRoom({ log: (text) => console.log(`room: ${text}`) });
  private readonly sockets = new Set<WebSocket>();
  private lastActive = Date.now();

  /** Makes the room for its code; false if it was already made (the code is taken). */
  async create(): Promise<boolean> {
    if ((await this.ctx.storage.get('created')) !== undefined) {
      return false;
    }
    await this.ctx.storage.put({ created: Date.now(), emptySince: Date.now() });
    await this.ctx.storage.setAlarm(Date.now() + RELAY_LIMITS.checkSeconds * 1000);
    return true;
  }

  override async fetch(request: Request): Promise<Response> {
    if ((await this.ctx.storage.get('created')) === undefined) {
      return new Response('No such room', { status: 404 });
    }
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a websocket', { status: 426 });
    }
    const [page, socket] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    socket.accept();
    this.sockets.add(socket);
    await this.ctx.storage.delete('emptySince');
    const client: RelayClient = { send: (event, data) => sendTo(socket, encodeFrame(event, data)) };
    let window: Window | undefined;
    socket.addEventListener('message', (event) => {
      const text: unknown = event.data;
      const counted = take(window, Date.now() / 1000, RELAY_LIMITS.framesPerSecond, 1);
      window = counted.window;
      const frame =
        typeof text === 'string' && text.length <= RELAY_LIMITS.frameBytes
          ? decodeFrame(text)
          : undefined;
      if (!counted.allowed || frame === undefined) {
        socket.close(RELAY_CLOSE.refused, 'Refused: too much, too big, or not a frame');
        return;
      }
      if (frame.event === 'hp:coop:msg') {
        this.lastActive = Date.now();
      }
      this.room.receive(client, frame.event, frame.data);
    });
    const gone = (): void => {
      if (!this.sockets.delete(socket)) {
        return;
      }
      this.room.leave(client);
      if (this.sockets.size === 0) {
        void this.ctx.storage.put('emptySince', Date.now());
      }
    };
    socket.addEventListener('close', gone);
    socket.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: page });
  }

  /** Every few minutes: close a room idle too long, forget one empty too long. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    const emptySince = await this.ctx.storage.get<number>('emptySince');
    const empty = this.sockets.size === 0;
    const forgotten = empty && (emptySince ?? 0) <= now - RELAY_LIMITS.emptySeconds * 1000;
    const idle = !empty && this.lastActive <= now - RELAY_LIMITS.idleSeconds * 1000;
    if (forgotten || idle) {
      for (const socket of this.sockets) {
        socket.close(RELAY_CLOSE.closed, 'The room closed');
      }
      this.sockets.clear();
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(now + RELAY_LIMITS.checkSeconds * 1000);
  }
}

/** Sends, ignoring a socket already closing (its `close` event is on its way). */
function sendTo(socket: WebSocket, text: string): void {
  try {
    socket.send(text);
  } catch {
    // Closing: `gone` will run.
  }
}
