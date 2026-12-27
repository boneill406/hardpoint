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
  const join = (p: FakePage, key: string): void =>
    handlers.get('hp:coop:join')?.({ key }, p.client);
  const seatOf = (p: FakePage): unknown =>
    p.got.filter(([event]) => event === 'hp:coop:seat').at(-1)?.[1];
  const runs = (p: FakePage): number => p.got.filter(([event]) => event === 'hp:coop:run').length;
  return { page, join, seatOf, runs };
}

describe('co-op relay (ADR-0010)', () => {
  it('a page reloaded before its old connection closes takes its own seat back, and both start a new run', () => {
    const r = relay();
    const [mine, his] = [r.page(), r.page()];
    r.join(mine, 'mine');
    r.join(his, 'his');
    expect(r.runs(his)).toBe(1);
    const reloaded = r.page();
    r.join(reloaded, 'mine'); // the old page's socket is still open
    expect(reloaded.got.some(([event]) => event === 'hp:coop:full')).toBe(false);
    expect(r.seatOf(reloaded)).toEqual({ seat: 1 });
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
    expect(r.seatOf(again)).toEqual({ seat: 1 });
    expect(r.runs(again)).toBe(0); // still waiting for the other player
    const his = r.page();
    r.join(his, 'his');
    expect(r.seatOf(his)).toEqual({ seat: 2 });
  });

  it('a third tab is turned away', () => {
    const r = relay();
    const pages = [r.page(), r.page(), r.page()];
    pages.forEach((p, i) => r.join(p, `tab${i}`));
    expect(pages[2]?.got).toEqual([['hp:coop:full', {}]]);
  });
});
