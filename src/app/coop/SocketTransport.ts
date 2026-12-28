import type { CoopTransport } from './CoopTransport';
import { decodeFrame, encodeFrame } from './relayFrame';

/** What `SocketTransport` uses of a browser `WebSocket`, so tests can stand in for one. */
export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((message: { readonly data: unknown }) => void) | null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null;
  send(text: string): void;
}

export interface SocketTransportOptions {
  /** Opens a socket to `url`; a browser `WebSocket` by default. */
  readonly open?: (url: string) => SocketLike;
  /** Runs `then` after `seconds`; `setTimeout` by default. */
  readonly after?: (seconds: number, then: () => void) => void;
}

/** Close codes the relay ends a socket with on purpose (`server/relayRules` RELAY_CLOSE): no reconnecting. */
export const CLOSED_FOR_GOOD = { from: 4000, to: 4999 } as const;

/** Waits between tries to reconnect (s): doubling from the first, never more than the last. */
export const RECONNECT = { first: 0.5, most: 8 } as const;

/**
 * Co-op over a websocket of its own (hosting plan step 2), to the hosted
 * relay. Frames are `relayFrame`'s JSON. Sends made while it isn't open wait
 * and go out once it is, after `onOpen` (which joins again: the relay gives
 * the tab its seat back by its key). A dropped connection is tried again,
 * waiting longer each time; one the relay closed on purpose (4000–4999) is
 * not, and is told as the event `hp:coop:closed` ({ code, reason }).
 */
export class SocketTransport implements CoopTransport {
  private socket: SocketLike | undefined;
  private isOpen = false;
  private wait: number = RECONNECT.first;
  private readonly queued: string[] = [];
  private readonly handlers = new Map<string, ((data: unknown) => void)[]>();
  private readonly open: (url: string) => SocketLike;
  private readonly after: (seconds: number, then: () => void) => void;

  constructor(
    private readonly url: string,
    options: SocketTransportOptions = {},
  ) {
    this.open = options.open ?? browserSocket;
    this.after = options.after ?? ((seconds, then): void => void setTimeout(then, seconds * 1000));
  }

  connect(onOpen: () => void): void {
    const socket = this.open(this.url);
    this.socket = socket;
    socket.onopen = (): void => {
      this.isOpen = true;
      this.wait = RECONNECT.first;
      onOpen();
      for (const text of this.queued.splice(0)) {
        socket.send(text);
      }
    };
    socket.onmessage = ({ data }): void => {
      const frame = decodeFrame(data);
      if (frame !== undefined) {
        this.handlers.get(frame.event)?.forEach((handler) => handler(frame.data));
      }
    };
    socket.onclose = ({ code, reason }): void => {
      if (this.socket !== socket) {
        return;
      }
      this.isOpen = false;
      if (code >= CLOSED_FOR_GOOD.from && code <= CLOSED_FOR_GOOD.to) {
        // The relay ended it on purpose (the room closed, a limit broken): trying again won't help.
        this.handlers.get('hp:coop:closed')?.forEach((handler) => handler({ code, reason }));
        return;
      }
      const wait = this.wait;
      this.wait = Math.min(RECONNECT.most, wait * 2);
      this.after(wait, () => this.connect(onOpen));
    };
  }

  on(event: string, handler: (data: unknown) => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  send(event: string, data: unknown): void {
    const text = encodeFrame(event, data);
    if (this.isOpen && this.socket !== undefined) {
      this.socket.send(text);
    } else {
      this.queued.push(text);
    }
  }
}

/** A browser `WebSocket` as a `SocketLike`. */
function browserSocket(url: string): SocketLike {
  const socket = new WebSocket(url);
  const like: SocketLike = {
    onopen: null,
    onmessage: null,
    onclose: null,
    send: (text) => socket.send(text),
  };
  socket.onopen = (): void => like.onopen?.();
  socket.onmessage = (message): void => like.onmessage?.({ data: message.data });
  socket.onclose = (event): void => like.onclose?.({ code: event.code, reason: event.reason });
  return like;
}
