import { EventEmitter } from 'node:events';
import type { ViteDevServer, WebSocketClient } from 'vite';
import { describe, expect, it } from 'vitest';
import { coopRelay } from '../../tools/coopRelay';

type Handler = (data: unknown, client: WebSocketClient) => void;

/** A page's connection: what the relay sent it, and a socket to close. */
interface FakePage {
  readonly client: WebSocketClient;
  readonly got: [string, unknown][];
  readonly socket: EventEmitter;
}

function relay() {
  const handlers = new Map<string, Handler>();
  const server = {
    ws: { on: (event: string, handler: Handler) => handlers.set(event, handler) },
    config: { logger: { info: () => undefined } },
  } as unknown as ViteDevServer;
  const plugin = coopRelay();
  (plugin.configureServer as (server: ViteDevServer) => void)(server);
  const page = (): FakePage => {
    const got: [string, unknown][] = [];
    const socket = new EventEmitter();
    const client = { socket, send: (event: string, data: unknown) => got.push([event, data]) };
    return { client: client as unknown as WebSocketClient, got, socket };
  };
  const join = (p: FakePage, key: string, query = '?coop=on'): void =>
    handlers.get('hp:coop:join')?.({ key, query }, p.client);
  const send = (p: FakePage, event: string, data: unknown = {}): void =>
    handlers.get(event)?.(data, p.client);
  const last = (p: FakePage, event: string): unknown =>
    p.got.filter(([name]) => name === event).at(-1)?.[1];
  const seatOf = (p: FakePage): unknown => last(p, 'hp:coop:seat');
  const runs = (p: FakePage): number => p.got.filter(([event]) => event === 'hp:coop:run').length;
  /** Both pages in the lobby, player 1's match set, player 2 ready, Start: both load the match. */
  const launch = (first: FakePage, second: FakePage): void => {
    join(first, 'mine');
    join(second, 'his');
    send(first, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
    send(second, 'hp:coop:ready', { on: true });
    send(first, 'hp:coop:launch');
  };
  return { page, join, send, last, seatOf, runs, launch };
}

const MATCH = '?coop=on&mode=campaign';

describe('co-op relay (ADR-0010)', () => {
  it('opens on the lobby: who is in and who is ready, and no run', () => {
    const r = relay();
    const [mine, his] = [r.page(), r.page()];
    r.join(mine, 'mine');
    expect(r.seatOf(mine)).toEqual({ seat: 1, phase: 'lobby' });
    r.join(his, 'his');
    r.send(his, 'hp:coop:ready', { on: true });
    expect(r.last(mine, 'hp:coop:lobby')).toEqual({
      players: [
        { present: true, ready: false },
        { present: true, ready: true },
      ],
      match: undefined,
    });
    expect(r.runs(mine) + r.runs(his)).toBe(0);
  });

  it("starts only on player 1's Start with player 2 ready, and sends both the match to load", () => {
    const r = relay();
    const [mine, his] = [r.page(), r.page()];
    r.join(mine, 'mine');
    r.join(his, 'his');
    r.send(mine, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
    r.send(mine, 'hp:coop:launch');
    expect(r.last(his, 'hp:coop:launch')).toBeUndefined(); // player 2 isn't ready
    r.send(his, 'hp:coop:ready', { on: true });
    r.send(his, 'hp:coop:launch'); // only player 1 starts
    expect(r.last(his, 'hp:coop:launch')).toBeUndefined();
    r.send(mine, 'hp:coop:launch');
    expect(r.last(mine, 'hp:coop:launch')).toEqual({ query: MATCH });
    expect(r.last(his, 'hp:coop:launch')).toEqual({ query: MATCH });
  });

  it('deals the run once both pages have loaded the match; a page on another address is sent to it', () => {
    const r = relay();
    const [mine, his] = [r.page(), r.page()];
    r.launch(mine, his);
    const [mine2, his2] = [r.page(), r.page()];
    r.join(mine2, 'mine', MATCH);
    expect(r.runs(mine2)).toBe(0);
    r.join(his2, 'his', '?coop=on'); // still the lobby's address
    expect(r.last(his2, 'hp:coop:launch')).toEqual({ query: MATCH });
    expect(r.runs(mine2)).toBe(0);
    const his3 = r.page();
    r.join(his3, 'his', MATCH);
    expect(r.runs(mine2)).toBe(1);
    expect(r.runs(his3)).toBe(1);
  });

  it('Lobby ends the match for both, not ready', () => {
    const r = relay();
    const [mine, his] = [r.page(), r.page()];
    r.launch(mine, his);
    const [mine2, his2] = [r.page(), r.page()];
    r.join(mine2, 'mine', MATCH);
    r.join(his2, 'his', MATCH);
    r.send(his2, 'hp:coop:lobby');
    expect(r.last(mine2, 'hp:coop:lobby')).toEqual({
      players: [
        { present: true, ready: false },
        { present: true, ready: false },
      ],
      match: 'Campaign',
    });
    r.send(mine2, 'hp:coop:restart'); // no run in the lobby
    expect(r.runs(mine2)).toBe(1);
  });

  it('a page reloaded before its old connection closes takes its own seat back, and both start a new run', () => {
    const r = relay();
    const [first, second] = [r.page(), r.page()];
    r.launch(first, second);
    const [mine, his] = [r.page(), r.page()];
    r.join(mine, 'mine', MATCH);
    r.join(his, 'his', MATCH);
    expect(r.runs(his)).toBe(1);
    const reloaded = r.page();
    r.join(reloaded, 'mine', MATCH); // the old page's socket is still open
    expect(reloaded.got.some(([event]) => event === 'hp:coop:full')).toBe(false);
    expect(r.seatOf(reloaded)).toEqual({ seat: 1, phase: 'match' });
    expect(r.runs(his)).toBe(2);
    mine.socket.emit('close'); // the old page finally lets go: nobody has left
    expect(his.got.some(([event]) => event === 'hp:coop:left')).toBe(false);
  });

  it('a page reloaded while alone is still player 1, not player 2 beside its own ghost', () => {
    const r = relay();
    const first = r.page();
    r.join(first, 'mine');
    const again = r.page();
    r.join(again, 'mine');
    expect(r.seatOf(again)).toEqual({ seat: 1, phase: 'lobby' });
    const his = r.page();
    r.join(his, 'his');
    expect(r.seatOf(his)).toEqual({ seat: 2, phase: 'lobby' });
  });

  it('a third tab is turned away', () => {
    const r = relay();
    const pages = [r.page(), r.page(), r.page()];
    pages.forEach((p, i) => r.join(p, `tab${i}`));
    expect(pages[2]?.got).toEqual([['hp:coop:full', {}]]);
  });
});
