import { isCode } from './roomCode';

/** What asking the hosted relay for a room gave: its code, or why not, in words for the menu. */
export type RoomAnswer =
  | { readonly ok: true; readonly code: string }
  | { readonly ok: false; readonly reason: string; readonly missing?: boolean };

/** `fetch`, or a stand-in for tests. */
export type Fetch = (
  url: string,
  init: { readonly method: 'POST' },
) => Promise<{ readonly status: number; json(): Promise<unknown> }>;

/**
 * The hosted relay's address (hosting plan step 4), built in with
 * `VITE_RELAY_URL`: `/relay` on the hosted site (`npm run deploy`), the
 * same origin as the game. None in a plain build.
 */
export function relayBase(): string | undefined {
  const url: unknown = import.meta.env.VITE_RELAY_URL;
  return typeof url === 'string' && url !== '' ? url : undefined;
}

/** The websocket address of room `code`, `base` taken from the page at `page` (its href). */
export function roomSocketUrl(base: string, code: string, page: string): string {
  const url = new URL(`${base.replace(/\/$/, '')}/${code}`, page);
  url.protocol =
    url.protocol === 'https:' ? 'wss:' : url.protocol === 'http:' ? 'ws:' : url.protocol;
  return url.toString();
}

/** The link that opens room `code` on the site at `page`: what Host's Copy link gives the other player. */
export function roomLink(page: string, code: string): string {
  const url = new URL(page);
  return `${url.origin}${url.pathname}?coop=host&room=${code}`;
}

/** Host: asks the relay for a new room (`POST /relay/new`). */
export async function createRoom(base: string, fetchFn: Fetch): Promise<RoomAnswer> {
  try {
    const answer = await fetchFn(`${base}/new`, { method: 'POST' });
    if (answer.status === 429) {
      return { ok: false, reason: 'Too many rooms made from here this hour: try again later' };
    }
    const body = answer.status === 200 ? await answer.json() : undefined;
    const code =
      typeof body === 'object' && body !== null && 'code' in body ? body.code : undefined;
    return typeof code === 'string' && isCode(code)
      ? { ok: true, code }
      : { ok: false, reason: `The relay couldn't make a room (${answer.status})` };
  } catch {
    return { ok: false, reason: "Couldn't reach the relay: check the connection" };
  }
}

/**
 * Join: whether room `code` exists, before the page loads into it. A room
 * answers a POST that isn't a websocket with 426; one never made, 404 (a
 * POST, not a GET, so the browser sends the Origin the relay checks).
 */
export async function checkRoom(base: string, code: string, fetchFn: Fetch): Promise<RoomAnswer> {
  if (!isCode(code)) {
    return { ok: false, reason: 'A room code is 6 characters' };
  }
  try {
    const answer = await fetchFn(`${base}/${code}`, { method: 'POST' });
    switch (answer.status) {
      case 426:
        return { ok: true, code };
      case 404:
        return {
          ok: false,
          missing: true,
          reason: `No room ${code}: check the code (a room closes after 2 hours idle)`,
        };
      case 429:
        return { ok: false, reason: 'Too many tries from here: wait a minute' };
      default:
        return { ok: false, reason: `The relay didn't answer as expected (${answer.status})` };
    }
  } catch {
    return { ok: false, reason: "Couldn't reach the relay: check the connection" };
  }
}
