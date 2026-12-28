import type { CoopTransport } from './CoopTransport';

/**
 * Co-op through the dev server (ADR-0010): Vite's hot-reload websocket, which
 * `tools/coopRelay` listens on. Vite reconnects it itself, reloading the page
 * when the server comes back, so it is open from the start.
 */
export class HmrTransport implements CoopTransport {
  /** Whether this page came from the dev server, so there is a relay on its socket. */
  static available(): boolean {
    return import.meta.hot !== undefined;
  }

  connect(onOpen: () => void): void {
    onOpen();
  }

  on(event: string, handler: (data: unknown) => void): void {
    import.meta.hot?.on(event, handler);
  }

  send(event: string, data: unknown): void {
    import.meta.hot?.send(event, data);
  }
}
