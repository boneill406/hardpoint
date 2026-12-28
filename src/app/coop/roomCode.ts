/**
 * Co-op room codes (hosting plan steps 3–4): made by the hosted relay, typed
 * or pasted by the player who joins, carried in the page's query as `room=`.
 * Shared by the Worker (`server/relay.ts`) and the browser.
 */

/** Six characters with nothing that reads as another (no 0/O, 1/I/L, U/V): 29 characters, about 594 million codes. */
export const ROOM_CODE = { alphabet: 'ABCDEFGHJKMNPQRSTWXYZ23456789', length: 6 } as const;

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

/**
 * What a player typed or pasted, as much of a code as it holds: a pasted
 * link gives its `room=`; letters are made capitals and anything not in the
 * alphabet is left out, up to the code's length.
 */
export function readCode(text: string): string {
  const linked = /[?&]room=([^&#\s]*)/i.exec(text);
  const raw = (linked?.[1] ?? text).toUpperCase();
  return [...raw]
    .filter((c) => ROOM_CODE.alphabet.includes(c))
    .join('')
    .slice(0, ROOM_CODE.length);
}
