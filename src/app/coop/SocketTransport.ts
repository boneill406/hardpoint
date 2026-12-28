import type { CoopTransport } from './CoopTransport';
import { decodeFrame, encodeFrame } from './relayFrame';

/** What `SocketTransport` uses of a browser `WebSocket`, so tests can stand in for one. */
export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((message: { readonly data: unknown }) => void) | null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null;
  send(text: string): void;
  close(): void;
}

export interface SocketTransportOptions {
  /** Opens a socket to `url`; a browser `WebSocket` by default. */
  readonly open?: (url: string) => SocketLike;
  /** Runs `then` after `seconds`; `setTimeout` by default. */
  readonly after?: (seconds: number, then: () => void) => void;
  /** A clock in ms for timing pings; `performance.now` by default. */
  readonly now?: () => number;
}

/** Close codes the relay ends a socket with on purpose (`server/relayRules` RELAY_CLOSE): no reconnecting. */
export const CLOSED_FOR_GOOD = { from: 4000, to: 4999 } as const;

/** Waits between tries to reconnect (s): doubling from the first, never more than the last. */
export const RECONNECT = { first: 0.5, most: 8 } as const;

/**
 * The heartbeat (s): a ping this often, which the relay answers. A socket that
 * has heard nothing for `missed` pings in a row counts as dropped: a browser
 * can take minutes to notice a connection that died on a wifi change.
 */
export const HEARTBEAT = { every: 2, missed: 3 } as const;

/**
 * Co-op over a websocket of its own (hosting plan step 2), to the hosted
 * relay. Frames are `relayFrame`'s JSON. Sends made while it isn't open wait
 * and go out once it is, after `onOpen` (which joins again: the relay gives
 * the tab its seat back by its key). A dropped connection is tried again,
 * waiting longer each time; one the relay closed on purpose (4000–4999) is
 * not, and is told as the event `hp:coop:closed` ({ code, reason }).
 * Each time it starts reconnecting it says so with the event `hp:coop:down`,
 * so the game can hold (T-279). A heartbeat (`HEARTBEAT`) finds connections
 * that died without closing, and times the round trip to the relay (hosting
 * plan step 6): each ping carries when it was sent and the last time measured,
 * the relay's answer the partner's, told as the event `hp:coop:latency`
 * ({ you, partner } in ms).
 */
export class SocketTransport implements CoopTransport {
  private socket: SocketLike | undefined;
  private isOpen = false;
  private wait: number = RECONNECT.first;
  /** Heartbeats since the open socket last heard anything. */
  private silent = 0;
  private readonly queued: string[] = [];
  private readonly handlers = new Map<string, ((data: unknown) => void)[]>();
  private readonly open: (url: string) => SocketLike;
  private readonly after: (seconds: number, then: () => void) => void;
  private readonly now: () => number;
  /** The last round trip to the relay (ms), once one is measured. */
  private ms: number | undefined;

  constructor(
    private readonly url: string,
    options: SocketTransportOptions = {},
  ) {
    this.open = options.open ?? browserSocket;
    this.after = options.after ?? ((seconds, then): void => void setTimeout(then, seconds * 1000));
    this.now = options.now ?? ((): number => performance.now());
  }

  connect(onOpen: () => void): void {
    const socket = this.open(this.url);
    this.socket = socket;
    socket.onopen = (): void => {
      this.isOpen = true;
      this.wait = RECONNECT.first;
      this.silent = 0;
      onOpen();
      for (const text of this.queued.splice(0)) {
        socket.send(text);
      }
      this.after(HEARTBEAT.every, () => this.beat(socket, onOpen));
    };
    socket.onmessage = ({ data }): void => {
      if (this.socket === socket) {
        this.silent = 0;
      }
      const frame = decodeFrame(data);
      if (frame !== undefined) {
        this.handlers.get(frame.event)?.forEach((handler) => handler(frame.data));
        if (frame.event === 'hp:coop:pong') {
          this.timed(frame.data);
        }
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
      this.lost(onOpen);
    };
  }

  /** One heartbeat of `socket`: a ping, unless it has been silent too long, when it is given up. */
  private beat(socket: SocketLike, onOpen: () => void): void {
    if (this.socket !== socket || !this.isOpen) {
      return;
    }
    this.silent++;
    if (this.silent > HEARTBEAT.missed) {
      // Dead without closing: its close, whenever it comes, is ignored (`this.socket` moves on).
      this.socket = undefined;
      this.isOpen = false;
      socket.close();
      this.lost(onOpen);
      return;
    }
    socket.send(encodeFrame('hp:coop:ping', { at: this.now(), ms: this.ms }));
    this.after(HEARTBEAT.every, () => this.beat(socket, onOpen));
  }

  /** The relay's answer to a ping: the round trip it took, and the partner's last, told on. */
  private timed(data: unknown): void {
    const at = isRecord(data) ? data.at : undefined;
    if (typeof at !== 'number' || !Number.isFinite(at)) {
      return;
    }
    this.ms = Math.max(0, Math.round(this.now() - at));
    const partner = isRecord(data) && typeof data.partner === 'number' ? data.partner : undefined;
    this.handlers.get('hp:coop:latency')?.forEach((handler) => handler({ you: this.ms, partner }));
  }

  /** The connection dropped: say so, and try again after the wait, doubled for next time. */
  private lost(onOpen: () => void): void {
    this.handlers.get('hp:coop:down')?.forEach((handler) => handler({}));
    const wait = this.wait;
    this.wait = Math.min(RECONNECT.most, wait * 2);
    this.after(wait, () => this.connect(onOpen));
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
    close: () => socket.close(),
  };
  socket.onopen = (): void => like.onopen?.();
  socket.onmessage = (message): void => like.onmessage?.({ data: message.data });
  socket.onclose = (event): void => like.onclose?.({ code: event.code, reason: event.reason });
  return like;
}

function isRecord(data: unknown): data is Readonly<Record<string, unknown>> {
  return typeof data === 'object' && data !== null;
}
