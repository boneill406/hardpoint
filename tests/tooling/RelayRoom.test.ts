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

  it('answers a ping with its own time and the partner\u2019s last round trip (hosting plan step 6)', () => {
    const room = new RelayRoom();
    const [mine, his] = playing(room);
    room.receive(mine, 'hp:coop:ping', { at: 1000, ms: 24 });
    expect(last(mine, 'hp:coop:pong')).toEqual({ at: 1000 }); // his not timed yet
    room.receive(his, 'hp:coop:ping', { at: 2000, ms: 38.4 });
    expect(last(his, 'hp:coop:pong')).toEqual({ at: 2000, partner: 24 });
    room.receive(mine, 'hp:coop:ping', { at: 3000, ms: 'fast' }); // nonsense: forgotten
    expect(last(mine, 'hp:coop:pong')).toEqual({ at: 3000, partner: 38 });
    expect(last(his, 'hp:coop:pong')).toEqual({ at: 2000, partner: 24 });
    room.receive(his, 'hp:coop:ping', { at: 4000, ms: 1e9 });
    expect(last(his, 'hp:coop:pong')).toEqual({ at: 4000 });
    room.leave(his);
    room.receive(mine, 'hp:coop:ping', { at: 5000, ms: 24 });
    expect(last(mine, 'hp:coop:pong')).toEqual({ at: 5000 }); // nobody to report
  });

  describe('one build only (hosting plan step 5)', () => {
    const OLD = { build: 'abc1234-1', built: 1000 };
    const NEW = { build: 'def5678-2', built: 2000 };

    it('refuses a page on another build than its partner, telling both whose is older', () => {
      const room = new RelayRoom();
      const [mine, his] = [page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine', ...OLD });
      room.receive(his, 'hp:coop:join', { key: 'his', ...NEW });
      expect(count(his, 'hp:coop:seat')).toBe(0);
      expect(last(his, 'hp:coop:version')).toEqual({ yours: 'newer' });
      expect(last(mine, 'hp:coop:version')).toEqual({ yours: 'older' });
      // Not seated: nothing it sends counts, and the lobby still shows one player.
      room.receive(his, 'hp:coop:ready', { on: true });
      expect(last(mine, 'hp:coop:lobby')).toEqual({
        players: [
          { present: true, ready: false },
          { present: false, ready: false },
        ],
        match: undefined,
      });
    });

    it('seats the page once it reloads onto its partner\u2019s build', () => {
      const room = new RelayRoom();
      const [mine, his] = [page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine', ...NEW });
      room.receive(his, 'hp:coop:join', { key: 'his', ...OLD });
      const reloaded = page();
      room.receive(reloaded, 'hp:coop:join', { key: 'his', ...NEW });
      expect(last(reloaded, 'hp:coop:seat')).toEqual({ seat: 2, phase: 'lobby' });
    });

    it('seats a page it refused once its partner reloads onto the same build, in any order', () => {
      const room = new RelayRoom();
      const [mine, his] = [page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine', ...OLD });
      room.receive(his, 'hp:coop:join', { key: 'his', ...OLD });
      // A deploy: player 1 reloads first and is refused beside player 2's old page.
      const mineNew = page();
      room.receive(mineNew, 'hp:coop:join', { key: 'mine', ...NEW });
      expect(last(mineNew, 'hp:coop:version')).toEqual({ yours: 'newer' });
      room.leave(mine); // the old page's socket closes
      expect(count(mineNew, 'hp:coop:seat')).toBe(0);
      expect(count(mineNew, 'hp:coop:version')).toBe(1); // tried again, not told again
      // Player 2 reloads onto the new build: both are seated, with no reload of player 1's.
      const hisNew = page();
      room.receive(hisNew, 'hp:coop:join', { key: 'his', ...NEW });
      room.leave(his);
      expect(last(hisNew, 'hp:coop:seat')).toEqual({ seat: 2, phase: 'lobby' });
      expect(last(mineNew, 'hp:coop:seat')).toEqual({ seat: 1, phase: 'lobby' });
      expect(last(mineNew, 'hp:coop:lobby')).toEqual({
        players: [
          { present: true, ready: false },
          { present: true, ready: false },
        ],
        match: undefined,
      });
    });

    it('seats a refused page when its partner leaves, and forgets one whose socket closed', () => {
      const room = new RelayRoom();
      const [mine, his, other] = [page(), page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine', ...OLD });
      room.receive(his, 'hp:coop:join', { key: 'his', ...NEW });
      room.receive(other, 'hp:coop:join', { key: 'other', ...NEW });
      room.leave(other); // gave up and closed: never seated later
      room.leave(mine);
      expect(last(his, 'hp:coop:seat')).toEqual({ seat: 2, phase: 'lobby' });
      expect(count(other, 'hp:coop:seat')).toBe(0);
    });

    it('treats a page that says no build as another build, the older one', () => {
      const room = new RelayRoom();
      const [mine, his] = [page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine' });
      room.receive(his, 'hp:coop:join', { key: 'his', ...NEW });
      expect(last(his, 'hp:coop:version')).toEqual({ yours: 'newer' });
      expect(last(mine, 'hp:coop:version')).toEqual({ yours: 'older' });
    });

    it('lets the first page of a room in on any build, and its own reload onto a new one', () => {
      const room = new RelayRoom();
      const mine = page();
      room.receive(mine, 'hp:coop:join', { key: 'mine', ...OLD });
      const reloaded = page();
      room.receive(reloaded, 'hp:coop:join', { key: 'mine', ...NEW });
      expect(last(reloaded, 'hp:coop:seat')).toEqual({ seat: 1, phase: 'lobby' });
      expect(count(reloaded, 'hp:coop:version')).toBe(0);
    });

    it('says "different" for two builds stamped at the same moment', () => {
      const room = new RelayRoom();
      const [mine, his] = [page(), page()];
      room.receive(mine, 'hp:coop:join', { key: 'mine', build: 'a', built: 5 });
      room.receive(his, 'hp:coop:join', { key: 'his', build: 'b', built: 5 });
      expect(last(his, 'hp:coop:version')).toEqual({ yours: 'different' });
      expect(last(mine, 'hp:coop:version')).toEqual({ yours: 'different' });
    });
  });
});
