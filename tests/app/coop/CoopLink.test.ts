import { describe, expect, it } from 'vitest';
import type { BuildStamp } from '../../../src/app/coop/buildStamp';
import { CoopLink, type CoopHandlers, type CoopMessage } from '../../../src/app/coop/CoopLink';
import type { CoopTransport } from '../../../src/app/coop/CoopTransport';
import { RelayRoom, type RelayClient } from '../../../tools/relay/RelayRoom';

const MATCH = '?coop=on&mode=campaign';

/**
 * A page's connection to a room in the test: up, or dropped (what it sends
 * waits, as `SocketTransport` holds it; what the room sends it is lost).
 */
class FakeTransport implements CoopTransport {
  private client: RelayClient | undefined;
  private onOpen: () => void = () => undefined;
  private readonly queued: [string, unknown][] = [];
  private readonly handlers = new Map<string, ((data: unknown) => void)[]>();

  constructor(private readonly room: RelayRoom) {}

  connect(onOpen: () => void): void {
    this.onOpen = onOpen;
    this.up();
  }

  on(event: string, handler: (data: unknown) => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  send(event: string, data: unknown): void {
    // Through JSON, as on the wire.
    const copy: unknown = JSON.parse(JSON.stringify(data));
    if (this.client === undefined) {
      this.queued.push([event, copy]);
    } else {
      this.room.receive(this.client, event, copy);
    }
  }

  /** The connection dies; `seen`: whether the room notices it closing. */
  drop(seen: boolean): void {
    const client = this.client;
    this.client = undefined;
    if (seen && client !== undefined) {
      this.room.leave(client);
    }
    this.emit('hp:coop:down', {});
  }

  /** Connected (again): a new client to the room, joining first, then what waited. */
  up(): void {
    const client: RelayClient = {
      send: (event, data) => {
        if (this.client === client) {
          this.emit(event, JSON.parse(JSON.stringify(data)));
        }
      },
    };
    this.client = client;
    this.onOpen();
    for (const [event, data] of this.queued.splice(0)) {
      this.room.receive(client, event, data);
    }
  }

  private emit(event: string, data: unknown): void {
    this.handlers.get(event)?.forEach((handler) => handler(data));
  }
}

/** A page with a link on a fake transport, recording what reached it. */
function pageOn(room: RelayRoom, key: string, build: BuildStamp = { id: 'dev', at: 0 }) {
  const transport = new FakeTransport(room);
  const got: CoopMessage[] = [];
  const said: string[] = [];
  const handlers: CoopHandlers = {
    onSeat: () => undefined,
    onLobby: () => undefined,
    onLaunch: () => undefined,
    onRun: () => said.push('run'),
    onMessage: (message) => got.push(message),
    onLeft: () => said.push('left'),
    onFull: () => undefined,
    onVersion: (yours) => said.push(`version: ${yours}`),
    onClosed: () => undefined,
    onDown: () => said.push('down'),
    onResumed: (partner) => said.push(partner ? 'resumed' : 'resumed alone'),
    onBack: () => said.push('back'),
  };
  const link = new CoopLink(handlers, transport, () => ({ key, query: MATCH }), build);
  return { link, transport, got, said };
}

/** Both pages in a run: the relay put straight into the match phase, as after a launch. */
function inARun() {
  const room = new RelayRoom({ random: () => 0.25 });
  const lobby = [{}, {}].map(() => ({ send: (): void => undefined }));
  // The lobby pages run the same build the links do, as both reloads into a match would.
  room.receive(lobby[0]!, 'hp:coop:join', { key: 'a', build: 'dev', built: 0 });
  room.receive(lobby[1]!, 'hp:coop:join', { key: 'b', build: 'dev', built: 0 });
  room.receive(lobby[0]!, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
  room.receive(lobby[1]!, 'hp:coop:ready', { on: true });
  room.receive(lobby[0]!, 'hp:coop:launch', {});
  return [pageOn(room, 'a'), pageOn(room, 'b'), room] as const;
}

const pause = (on: boolean): CoopMessage => ({ type: 'pause', on });
const print = (tick: number): CoopMessage => ({ type: 'print', tick, print: `p${tick}` });

describe('co-op link: carrying on after a drop (T-279)', () => {
  it('delivers each message once, in order, when one page drops mid-run and comes back', () => {
    const [a, b] = inARun();
    expect(a.said).toEqual(['run']);
    a.link.send(print(1));
    b.link.send(print(1));
    b.transport.drop(true);
    expect(a.said).toContain('left');
    a.link.send(print(2)); // the room has nowhere to send it
    a.link.send(print(3));
    b.link.send(print(2)); // waits on b's side
    b.transport.up();
    expect(b.said.at(-1)).toBe('resumed');
    expect(a.said.at(-1)).toBe('back');
    a.link.send(print(4));
    expect(b.got).toEqual([print(1), print(2), print(3), print(4)]);
    expect(a.got).toEqual([print(1), print(2)]);
    expect(b.said.filter((s) => s === 'run')).toHaveLength(1);
  });

  it('carries on when the room never saw the old connection close', () => {
    const [a, b] = inARun();
    b.transport.drop(false); // half-open: the room still sends to it, and it is lost
    a.link.send(pause(true));
    a.link.send(pause(false));
    b.transport.up();
    expect(b.got).toEqual([pause(true), pause(false)]);
    expect(a.said).not.toContain('left');
    expect(a.said.at(-1)).toBe('back');
  });

  it('keeps only what the other page hasn\u2019t confirmed', () => {
    const [a, b] = inARun();
    for (let tick = 1; tick <= 5; tick++) {
      a.link.send(print(tick));
    }
    expect(a.link.waiting).toBe(5);
    b.link.send(pause(true)); // carries b's ack of all five
    expect(a.link.waiting).toBe(0);
    expect(b.link.waiting).toBe(1);
  });

  it('starts a new run when a page is reloaded, not resumed, and forgets what was owed', () => {
    const [a, , room] = inARun();
    a.link.send(print(1));
    const reloaded = pageOn(room, 'b'); // b's tab again, knowing no run
    expect(reloaded.said).toEqual(['run']);
    expect(a.said).toEqual(['run', 'run']);
    expect(a.link.waiting).toBe(0);
    reloaded.link.send(print(1));
    expect(a.got).toEqual([print(1)]);
  });
});

describe('co-op link: one build only (hosting plan step 5)', () => {
  it('tells each page whose build is older when the relay won\u2019t seat them together', () => {
    const room = new RelayRoom();
    const old = pageOn(room, 'old', { id: 'abc1234-1', at: 1000 });
    const fresh = pageOn(room, 'fresh', { id: 'def5678-2', at: 2000 });
    expect(fresh.said).toEqual(['version: newer']);
    expect(old.said).toEqual(['version: older']);
  });

  it('plays as usual when both pages run the same build', () => {
    const room = new RelayRoom();
    const build = { id: 'abc1234-1', at: 1000 };
    const mine = pageOn(room, 'mine', build);
    const his = pageOn(room, 'his', build);
    expect([...mine.said, ...his.said].filter((line) => line.startsWith('version'))).toEqual([]);
  });
});
