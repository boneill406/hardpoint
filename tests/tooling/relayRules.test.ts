import { describe, expect, it } from 'vitest';
import { isCode, makeCode, readCode, ROOM_CODE } from '../../src/app/coop/roomCode';
import { take } from '../../server/relayRules';

describe('hosted relay rules (hosting plan step 3)', () => {
  it('makes six-character codes from its alphabet, every character as likely', () => {
    const bytes = Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 256);
    const code = makeCode(bytes);
    expect(code).toHaveLength(ROOM_CODE.length);
    expect(isCode(code ?? '')).toBe(true);
    // Bytes at or above the fair cut (the largest multiple of the alphabet's size) are skipped.
    const fair = Math.floor(256 / ROOM_CODE.alphabet.length) * ROOM_CODE.alphabet.length;
    expect(makeCode(Uint8Array.from([fair, 255, 0, 1, 2, 3, 4, 5]))).toBe(
      ROOM_CODE.alphabet.slice(0, 6),
    );
    expect(makeCode(Uint8Array.from([255, 255, 0]))).toBeUndefined();
  });

  it('knows a code by its length and alphabet, nothing else', () => {
    expect(isCode('QX7FT2')).toBe(true);
    for (const text of [
      '',
      'QX7FT',
      'QX7FT2Z',
      'qx7ft2',
      'QX7FT0',
      'QXIFT2',
      '../ROOM',
      'QX7 T2',
    ]) {
      expect(isCode(text), text).toBe(false);
    }
    expect([...ROOM_CODE.alphabet].some((c) => '01ILOUV'.includes(c))).toBe(false);
  });

  it('reads a code from what a player typed or pasted (hosting plan step 4)', () => {
    expect(readCode('qx7ft2')).toBe('QX7FT2');
    expect(readCode(' QX7-FT2 ')).toBe('QX7FT2');
    expect(readCode('QX7FT2ZZZ')).toBe('QX7FT2');
    expect(readCode('https://hardpoint.example.workers.dev/?coop=host&room=QX7FT2')).toBe('QX7FT2');
    expect(readCode('?room=qx7ft2&coop=host')).toBe('QX7FT2');
    expect(readCode('QX0')).toBe('QX');
  });

  it('allows so many in a window, then none until the next', () => {
    let window;
    const allowed: boolean[] = [];
    for (const now of [0, 1, 2, 3, 59.9, 60, 61]) {
      const result = take(window, now, 3, 60);
      window = result.window;
      allowed.push(result.allowed);
    }
    expect(allowed).toEqual([true, true, true, false, false, true, true]);
  });
});
