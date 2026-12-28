import { describe, expect, it } from 'vitest';
import {
  checkRoom,
  createRoom,
  roomLink,
  roomSocketUrl,
  type Fetch,
} from '../../../src/app/coop/hostedRooms';

/** A relay that answers every POST with `status` (and `body`), recording what was asked. */
function relay(status: number, body: unknown = {}) {
  const asked: string[] = [];
  const fetchFn: Fetch = (url, init) => {
    asked.push(`${init.method} ${url}`);
    return Promise.resolve({ status, json: () => Promise.resolve(body) });
  };
  return { fetchFn, asked };
}

const down: Fetch = () => Promise.reject(new Error('offline'));

describe('hosted rooms (hosting plan step 4)', () => {
  it('turns the relay address into a room socket on the page\u2019s own host', () => {
    expect(roomSocketUrl('/relay', 'K7MP3Q', 'https://hp.example.workers.dev/?coop=host')).toBe(
      'wss://hp.example.workers.dev/relay/K7MP3Q',
    );
    expect(roomSocketUrl('/relay/', 'K7MP3Q', 'http://localhost:8787/')).toBe(
      'ws://localhost:8787/relay/K7MP3Q',
    );
    expect(roomSocketUrl('ws://localhost:4290', 'K7MP3Q', 'http://localhost:4211/')).toBe(
      'ws://localhost:4290/K7MP3Q',
    );
  });

  it('makes the link that opens a room, without the page\u2019s other options', () => {
    expect(roomLink('https://hp.example.workers.dev/?res=2&coop=host&room=OLD123', 'K7MP3Q')).toBe(
      'https://hp.example.workers.dev/?coop=host&room=K7MP3Q',
    );
  });

  it('Host: a new room\u2019s code, or why there is none', async () => {
    const made = relay(200, { code: 'K7MP3Q' });
    expect(await createRoom('/relay', made.fetchFn)).toEqual({ ok: true, code: 'K7MP3Q' });
    expect(made.asked).toEqual(['POST /relay/new']);
    expect(await createRoom('/relay', relay(429).fetchFn)).toMatchObject({ ok: false });
    expect(await createRoom('/relay', relay(200, { code: '../x' }).fetchFn)).toMatchObject({
      ok: false,
    });
    expect(await createRoom('/relay', down)).toMatchObject({ ok: false });
  });

  it('Join: a room that exists answers 426; one never made is missing', async () => {
    const open = relay(426);
    expect(await checkRoom('/relay', 'K7MP3Q', open.fetchFn)).toEqual({ ok: true, code: 'K7MP3Q' });
    expect(open.asked).toEqual(['POST /relay/K7MP3Q']);
    expect(await checkRoom('/relay', 'K7MP3Q', relay(404).fetchFn)).toMatchObject({
      ok: false,
      missing: true,
    });
    const busy = await checkRoom('/relay', 'K7MP3Q', relay(429).fetchFn);
    expect(busy).toMatchObject({ ok: false });
    expect('missing' in busy).toBe(false);
    const short = relay(426);
    expect(await checkRoom('/relay', 'K7M', short.fetchFn)).toMatchObject({ ok: false });
    expect(short.asked).toEqual([]);
    expect(await checkRoom('/relay', 'K7MP3Q', down)).toMatchObject({ ok: false });
  });
});
