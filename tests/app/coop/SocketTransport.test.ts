import { describe, expect, it } from 'vitest';
import { decodeFrame, encodeFrame } from '../../../src/app/coop/relayFrame';
import {
  HEARTBEAT,
  RECONNECT,
  SocketTransport,
  type SocketLike,
} from '../../../src/app/coop/SocketTransport';

const DROPPED = { code: 1006, reason: '' };

/** A socket that opens, delivers and closes when the test says. */
class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((message: { readonly data: unknown }) => void) | null = null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null = null;
  readonly sent: string[] = [];
  closed = false;

  send(text: string): void {
    this.sent.push(text);
  }

  close(): void {
    this.closed = true;
  }

  deliver(event: string, data: unknown): void {
    this.onmessage?.({ data: encodeFrame(event, data) });
  }
}

/** A transport on fake sockets and a clock the test moves. */
function setUp() {
  const sockets: FakeSocket[] = [];
  const timers: { at: number; then: () => void }[] = [];
  let now = 0;
  const transport = new SocketTransport('wss://relay.test/room', {
    open: (): SocketLike => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    after: (seconds, then) => timers.push({ at: now + seconds, then }),
    now: () => now * 1000,
  });
  const advance = (seconds: number): void => {
    now += seconds;
    for (const timer of timers.filter((t) => t.at <= now)) {
      timers.splice(timers.indexOf(timer), 1);
      timer.then();
    }
  };
  const events = (socket: FakeSocket | undefined): string[] =>
    (socket?.sent ?? []).map((text) => decodeFrame(text)?.event ?? '?');
  /** What `socket` sent with `event`, last. */
  const lastSent = (socket: FakeSocket | undefined, event: string): unknown =>
    (socket?.sent ?? [])
      .map((text) => decodeFrame(text))
      .filter((frame) => frame?.event === event)
      .at(-1)?.data;
  return { transport, sockets, advance, events, lastSent, pending: () => timers.length };
}

describe('relay frames (hosting plan step 2)', () => {
  it('round-trips an event and its data', () => {
    expect(decodeFrame(encodeFrame('hp:coop:ready', { on: true }))).toEqual({
      event: 'hp:coop:ready',
      data: { on: true },
    });
  });

  it('turns away what isn\u2019t a frame', () => {
    for (const text of ['not json', '[]', 'null', '{"data":1}', '{"event":3}', 42]) {
      expect(decodeFrame(text)).toBeUndefined();
    }
  });
});

describe('socket transport (hosting plan step 2)', () => {
  it('joins first once open, then sends what waited', () => {
    const { transport, sockets, events } = setUp();
    transport.connect(() => transport.send('hp:coop:join', { key: 'k' }));
    transport.send('hp:coop:ready', { on: true });
    expect(sockets[0]?.sent).toEqual([]);
    sockets[0]?.onopen?.();
    expect(events(sockets[0])).toEqual(['hp:coop:join', 'hp:coop:ready']);
    transport.send('hp:coop:launch', {});
    expect(events(sockets[0]).at(-1)).toBe('hp:coop:launch');
  });

  it('hands each event to its handlers and drops what isn\u2019t a frame', () => {
    const { transport, sockets } = setUp();
    const got: unknown[] = [];
    transport.on('hp:coop:seat', (data) => got.push(data));
    transport.connect(() => undefined);
    sockets[0]?.onopen?.();
    sockets[0]?.deliver('hp:coop:seat', { seat: 2, phase: 'lobby' });
    sockets[0]?.deliver('hp:coop:lobby', {});
    sockets[0]?.onmessage?.({ data: 'garbage' });
    expect(got).toEqual([{ seat: 2, phase: 'lobby' }]);
  });

  it('reconnects after a drop, waiting longer each time, and joins again', () => {
    const { transport, sockets, advance, events } = setUp();
    transport.connect(() => transport.send('hp:coop:join', { key: 'k' }));
    sockets[0]?.onopen?.();
    sockets[0]?.onclose?.(DROPPED);
    transport.send('hp:coop:msg', { run: 1 }); // while it's down: waits
    advance(RECONNECT.first - 0.01);
    expect(sockets).toHaveLength(1);
    advance(0.01);
    expect(sockets).toHaveLength(2);
    sockets[1]?.onclose?.(DROPPED); // failed again: twice the wait
    advance(RECONNECT.first * 2 - 0.01);
    expect(sockets).toHaveLength(2);
    advance(0.01);
    sockets[2]?.onopen?.();
    expect(events(sockets[2])).toEqual(['hp:coop:join', 'hp:coop:msg']);
  });

  it('stays closed when the relay closed it on purpose, and says why', () => {
    const { transport, sockets, advance, pending } = setUp();
    const closed: unknown[] = [];
    transport.on('hp:coop:closed', (data) => closed.push(data));
    transport.connect(() => undefined);
    sockets[0]?.onopen?.();
    sockets[0]?.onclose?.({ code: 4000, reason: 'The room closed' });
    advance(RECONNECT.most * 4);
    expect(sockets).toHaveLength(1);
    expect(pending()).toBe(0);
    expect(closed).toEqual([{ code: 4000, reason: 'The room closed' }]);
  });

  it('never waits longer than the most, and starts over once connected', () => {
    const { transport, sockets, advance } = setUp();
    transport.connect(() => undefined);
    for (let i = 0; i < 8; i++) {
      sockets.at(-1)?.onclose?.(DROPPED);
      advance(RECONNECT.most);
    }
    expect(sockets).toHaveLength(9);
    sockets.at(-1)?.onopen?.();
    sockets.at(-1)?.onclose?.(DROPPED);
    advance(RECONNECT.first);
    expect(sockets).toHaveLength(10);
  });

  it('says it is down each time it starts reconnecting', () => {
    const { transport, sockets, advance } = setUp();
    let downs = 0;
    transport.on('hp:coop:down', () => downs++);
    transport.connect(() => undefined);
    sockets[0]?.onopen?.();
    sockets[0]?.onclose?.(DROPPED);
    expect(downs).toBe(1);
    advance(RECONNECT.first);
    sockets[1]?.onclose?.(DROPPED);
    expect(downs).toBe(2);
  });

  it('pings while open and keeps a socket that hears back', () => {
    const { transport, sockets, advance, events } = setUp();
    transport.connect(() => undefined);
    sockets[0]?.onopen?.();
    for (let i = 0; i < HEARTBEAT.missed * 3; i++) {
      advance(HEARTBEAT.every);
      sockets[0]?.deliver('hp:coop:pong', {});
    }
    expect(events(sockets[0]).filter((event) => event === 'hp:coop:ping')).toHaveLength(
      HEARTBEAT.missed * 3,
    );
    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.closed).toBe(false);
  });

  it('times each ping\u2019s round trip and says it with the partner\u2019s (hosting plan step 6)', () => {
    const { transport, sockets, advance, lastSent } = setUp();
    const heard: unknown[] = [];
    transport.on('hp:coop:latency', (data) => heard.push(data));
    transport.connect(() => undefined);
    sockets[0]?.onopen?.();
    advance(HEARTBEAT.every);
    const ping = lastSent(sockets[0], 'hp:coop:ping') as { at: number; ms?: number };
    expect(ping.at).toBe(HEARTBEAT.every * 1000);
    expect(ping.ms).toBeUndefined(); // nothing timed yet
    advance(0.04);
    sockets[0]?.deliver('hp:coop:pong', { at: ping.at, partner: 55 });
    expect(heard).toEqual([{ you: 40, partner: 55 }]);
    advance(HEARTBEAT.every);
    expect(lastSent(sockets[0], 'hp:coop:ping')).toMatchObject({ ms: 40 });
    sockets[0]?.deliver('hp:coop:pong', {}); // an answer with no time: not timed
    expect(heard).toHaveLength(1);
  });

  it('gives up a socket that has gone silent without closing, and reconnects', () => {
    const { transport, sockets, advance, events } = setUp();
    let downs = 0;
    transport.on('hp:coop:down', () => downs++);
    transport.connect(() => transport.send('hp:coop:join', { key: 'k' }));
    sockets[0]?.onopen?.();
    for (let i = 0; i < HEARTBEAT.missed; i++) {
      advance(HEARTBEAT.every); // a ping each time, never answered
    }
    expect(downs).toBe(0);
    advance(HEARTBEAT.every);
    expect(sockets[0]?.closed).toBe(true);
    expect(downs).toBe(1);
    transport.send('hp:coop:msg', { run: 1 }); // waits for the new socket
    advance(RECONNECT.first);
    sockets[1]?.onopen?.();
    expect(events(sockets[1])).toEqual(['hp:coop:join', 'hp:coop:msg']);
    sockets[0]?.onclose?.(DROPPED); // the old one's close, late: ignored
    expect(downs).toBe(1);
    expect(sockets).toHaveLength(2);
  });
});
