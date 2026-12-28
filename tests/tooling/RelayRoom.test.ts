import { describe, expect, it } from 'vitest';
import { RelayRoom, type RelayClient } from '../../tools/relay/RelayRoom';

/** A page: what the room sent it, in order. */
interface Page extends RelayClient {
  readonly got: [string, unknown][];
}

function page(): Page {
  const got: [string, unknown][] = [];
  return { got, send: (event, data) => got.push([event, data]) };
}

const last = (p: Page, event: string): unknown =>
  p.got.filter(([name]) => name === event).at(-1)?.[1];
const count = (p: Page, event: string): number => p.got.filter(([name]) => name === event).length;

const MATCH = '?coop=on&mode=campaign';

/** Two pages joined, the match set, player 2 ready, Start; then both load it and a run is dealt. */
function playing(room: RelayRoom): [Page, Page] {
  const [mine, his] = [page(), page()];
  room.receive(mine, 'hp:coop:join', { key: 'mine' });
  room.receive(his, 'hp:coop:join', { key: 'his' });
  room.receive(mine, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
  room.receive(his, 'hp:coop:ready', { on: true });
  room.receive(mine, 'hp:coop:launch', {});
  const [mine2, his2] = [page(), page()];
  room.receive(mine2, 'hp:coop:join', { key: 'mine', query: MATCH });
  room.receive(his2, 'hp:coop:join', { key: 'his', query: MATCH });
  return [mine2, his2];
}

describe('relay room (hosting plan step 1)', () => {
  it('passes a message to the other page only, as it came', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    const message = { run: 1, message: { type: 'pause', on: true } };
    room.receive(mine, 'hp:coop:msg', message);
    expect(last(his, 'hp:coop:msg')).toEqual(message);
    expect(count(mine, 'hp:coop:msg')).toBe(0);
  });

  it('ignores pages without a seat, unknown events and malformed data', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    const stranger = page();
    room.receive(stranger, 'hp:coop:msg', { run: 1 });
    room.receive(stranger, 'hp:coop:restart', {});
    room.receive(mine, 'hp:coop:nonsense', { any: 'thing' });
    room.receive(mine, 'hp:coop:setup', 'not an object');
    room.receive(mine, 'hp:coop:join', null);
    expect(count(his, 'hp:coop:msg')).toBe(0);
    expect(count(his, 'hp:coop:run')).toBe(1);
    expect(stranger.got).toEqual([]);
  });

  it('deals seeds from its random numbers, a new run on each Restart', () => {
    const room = new RelayRoom({ random: () => 0.5 });
    const [mine, his] = playing(room);
    expect(last(his, 'hp:coop:run')).toEqual({ run: 1, seed: 2 ** 30 });
    room.receive(his, 'hp:coop:restart', {});
    expect(last(mine, 'hp:coop:run')).toEqual({ run: 2, seed: 2 ** 30 });
  });

  it('only player 1 sets the match, and only in the lobby', () => {
    const room = new RelayRoom();
    const [mine, his] = [page(), page()];
    room.receive(mine, 'hp:coop:join', { key: 'mine' });
    room.receive(his, 'hp:coop:join', { key: 'his' });
    room.receive(his, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
    expect(last(mine, 'hp:coop:lobby')).toMatchObject({ match: undefined });
    room.receive(mine, 'hp:coop:setup', { query: MATCH, label: 'Campaign' });
    expect(last(his, 'hp:coop:lobby')).toMatchObject({ match: 'Campaign' });
  });

  it('tells the partner when a page leaves a match, and shows the lobby when one leaves it', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    room.leave(his);
    expect(count(mine, 'hp:coop:left')).toBe(1);
    room.receive(mine, 'hp:coop:lobby', {});
    room.leave(mine);
    expect(room.empty).toBe(true);
  });

  it('leaves a seat alone when the connection closing is one its reload already replaced', () => {
    const room = new RelayRoom();
    const [old, his] = [page(), page()];
    room.receive(old, 'hp:coop:join', { key: 'mine' });
    room.receive(his, 'hp:coop:join', { key: 'his' });
    const reloaded = page();
    room.receive(reloaded, 'hp:coop:join', { key: 'mine' });
    room.leave(old);
    expect(last(his, 'hp:coop:lobby')).toMatchObject({
      players: [
        { present: true, ready: false },
        { present: true, ready: false },
      ],
    });
    expect(room.empty).toBe(false);
  });

  it('takes a page whose connection dropped back into the run under way, with no new run (T-279)', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    room.leave(his);
    expect(count(mine, 'hp:coop:left')).toBe(1);
    const back = page();
    room.receive(back, 'hp:coop:join', { key: 'his', query: MATCH, run: 1 });
    expect(last(back, 'hp:coop:resume')).toEqual({ run: 1, partner: true });
    expect(count(mine, 'hp:coop:back')).toBe(1);
    expect(count(mine, 'hp:coop:run')).toBe(1);
    expect(count(back, 'hp:coop:run')).toBe(0);
    // Messages pass both ways again, and a Restart still deals to both.
    room.receive(mine, 'hp:coop:msg', { run: 1, seq: 9 });
    expect(last(back, 'hp:coop:msg')).toEqual({ run: 1, seq: 9 });
    room.receive(back, 'hp:coop:restart', {});
    expect(last(mine, 'hp:coop:run')).toMatchObject({ run: 2 });
    expect(last(back, 'hp:coop:run')).toMatchObject({ run: 2 });
  });

  it('resumes a page whose old connection the room never saw close, and says if its partner is away', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    room.leave(mine);
    const back = page();
    room.receive(back, 'hp:coop:join', { key: 'his', query: MATCH, run: 1 }); // his old one still open
    expect(last(back, 'hp:coop:resume')).toEqual({ run: 1, partner: false });
    room.leave(his); // the old one's close, late
    expect(count(back, 'hp:coop:left')).toBe(0);
  });

  it('starts a new run for a reloaded page, or one with another run or match', () => {
    const room = new RelayRoom();
    const [mine] = playing(room);
    for (const join of [
      { key: 'his', query: MATCH }, // reloaded: knows no run
      { key: 'his', query: MATCH, run: 7 },
      { key: 'his', query: MATCH, run: '1' },
    ]) {
      const again = page();
      room.receive(again, 'hp:coop:join', join);
      expect(count(again, 'hp:coop:resume')).toBe(0);
      expect(count(again, 'hp:coop:run')).toBe(1);
    }
    expect(count(mine, 'hp:coop:back')).toBe(0);
    const elsewhere = page();
    room.receive(elsewhere, 'hp:coop:join', { key: 'his', query: '?coop=on', run: 4 });
    expect(count(elsewhere, 'hp:coop:resume')).toBe(0);
    expect(last(elsewhere, 'hp:coop:launch')).toEqual({ query: MATCH });
  });

  it('answers every ping', () => {
    const room = new RelayRoom();
    const [mine] = playing(room);
    const stranger = page();
    room.receive(mine, 'hp:coop:ping', {});
    room.receive(stranger, 'hp:coop:ping', {});
    expect(count(mine, 'hp:coop:pong')).toBe(1);
    expect(count(stranger, 'hp:coop:pong')).toBe(1);
  });
});
