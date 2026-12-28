/**
 * How a co-op page reaches the relay (hosting plan step 2): named events out
 * and in. `HmrTransport` rides on the dev server's hot-reload socket (ADR-0010);
 * `SocketTransport` on a websocket of its own, to the hosted relay.
 */
export interface CoopTransport {
  /** Starts connecting; `onOpen` runs on each (re)connection, before anything queued is sent. */
  connect(onOpen: () => void): void;
  on(event: string, handler: (data: unknown) => void): void;
  send(event: string, data: unknown): void;
}
