/**
 * One relay message on a plain websocket (hosting plan step 2): the event's
 * name and its data, as JSON. The dev server's relay needs none of this, since
 * Vite's own socket carries names; the hosted relay and `SocketTransport` share it.
 */
export interface RelayFrame {
  readonly event: string;
  readonly data: unknown;
}

export function encodeFrame(event: string, data: unknown): string {
  return JSON.stringify({ event, data });
}

/** The frame in `text`, or undefined if it isn't one: what comes over a socket isn't trusted. */
export function decodeFrame(text: unknown): RelayFrame | undefined {
  if (typeof text !== 'string') {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return undefined;
  }
  const { event, data } = parsed as { event?: unknown; data?: unknown };
  return typeof event === 'string' ? { event, data } : undefined;
}
