/**
 * The hosted relay's rules that need no Cloudflare (hosting plan step 3), so
 * they are tested with the rest: room codes, and the limits that keep the
 * relay from being guessed at, flooded or left running.
 */

/** Six characters with nothing that reads as another (no 0/O, 1/I/L, U/V): 29 characters, about 594 million codes. */
export const ROOM_CODE = { alphabet: 'ABCDEFGHJKMNPQRSTWXYZ23456789', length: 6 } as const;

export const RELAY_LIMITS = {
  /** Biggest frame a page may send (bytes): a host's batch of 600 ticks fits many times over. */
  frameBytes: 256 * 1024,
  /** Frames a page may send in one second: the game sends about 60. */
  framesPerSecond: 400,
  /** New rooms one address may make in an hour. */
  roomsPerHour: 10,
  /** Tries to join a room one address may make in a minute: guessing codes stays hopeless. */
  joinsPerMinute: 30,
  /** A room with players but no game messages this long (s) is closed. */
  idleSeconds: 2 * 60 * 60,
  /** A room nobody has been in this long (s) is forgotten: long enough to reload into a match. */
  emptySeconds: 10 * 60,
  /** How often a room looks at the two above (s). */
  checkSeconds: 5 * 60,
} as const;

/** Close codes the relay ends a socket with. Pages don't reconnect after these (4000–4999). */
export const RELAY_CLOSE = {
  /** The room closed: idle too long, or forgotten. */
  closed: 4000,
  /** The page broke a limit or sent what isn't a frame. */
  refused: 4008,
} as const;

/**
 * A code from random bytes, one character per byte below the largest
 * multiple of the alphabet's size (so every character is equally likely);
 * undefined if the bytes run out first (ask with more).
 */
export function makeCode(bytes: Uint8Array): string | undefined {
  const { alphabet, length } = ROOM_CODE;
  const fair = Math.floor(256 / alphabet.length) * alphabet.length;
  let code = '';
  for (const byte of bytes) {
    if (byte < fair) {
      code += alphabet[byte % alphabet.length];
      if (code.length === length) {
        return code;
      }
    }
  }
  return undefined;
}

/** Whether `text` could be a room code: the length, and only the alphabet's characters. */
export function isCode(text: string): boolean {
  return text.length === ROOM_CODE.length && [...text].every((c) => ROOM_CODE.alphabet.includes(c));
}

/** A count over a fixed window of time. */
export interface Window {
  readonly start: number;
  readonly count: number;
}

/**
 * One more within `limit` per `seconds`, at `now` (s)? The window it leaves;
 * a new window starts once the old one has run out.
 */
export function take(
  window: Window | undefined,
  now: number,
  limit: number,
  seconds: number,
): { readonly allowed: boolean; readonly window: Window } {
  const current =
    window === undefined || now - window.start >= seconds ? { start: now, count: 0 } : window;
  if (current.count >= limit) {
    return { allowed: false, window: current };
  }
  return { allowed: true, window: { start: current.start, count: current.count + 1 } };
}
