import type { BuildAge, LobbyState } from '../../src/app/coop/LobbyState';

/** A page connected to the relay, as the room sees it: something to send to. */
export interface RelayClient {
  send(event: string, data: unknown): void;
}

/** What the room needs from where it runs: a log line, and random numbers for seeds. */
export interface RelayRoomOptions {
  readonly log?: (text: string) => void;
  /** 0 ≤ n < 1; seeds are dealt from it. `Math.random` by default. */
  readonly random?: () => number;
}

/** The events a page may send (`hp:coop:` and a name), each handled by `receive`. */
export const RELAY_EVENTS = [
  'hp:coop:join',
  'hp:coop:ready',
  'hp:coop:setup',
  'hp:coop:launch',
  'hp:coop:lobby',
  'hp:coop:restart',
  'hp:coop:msg',
  'hp:coop:ping',
] as const;

export type RelayEvent = (typeof RELAY_EVENTS)[number];

/**
 * One co-op room's rules (ADR-0010, menus plan D6), with no sockets in it, so
 * the same rules run in the dev server's relay (`tools/coopRelay`, over Vite's
 * websocket) and in the hosted one (hosting plan step 3), and are tested
 * directly. Whoever runs it tells it a page joined, sent something or left;
 * it answers by sending to the pages.
 *
 * Two seats. Two phases. The **lobby**: both pages show it; player 1 chooses
 * the match (`hp:coop:setup`), player 2 says ready, and player 1's Start
 * (`hp:coop:launch`, only with player 2 ready) sends both pages the match's
 * query to reload with. The **match**: a page that joins with that query is
 * in it, one with any other is told to load it; once both are in, the room
 * deals a run (number and seed), so both games start alike, and again on each
 * Restart. Either page's `hp:coop:lobby` ends the match: both go back to the
 * lobby, not ready.
 *
 * Each tab joins with a key it keeps across reloads (`CoopLink`), so a page
 * reloaded takes its own seat back, even before its old connection has
 * closed. A page whose connection dropped (not reloaded) joins with the run
 * it is in: it carries on in it (`hp:coop:resume`, the other told
 * `hp:coop:back`), with no new run. Everything a page sends is checked: on the hosted relay it comes
 * from the internet.
 *
 * Both pages must run the same build (hosting plan step 5), or their games
 * drift apart at once: a page joining with another build than its partner's
 * isn't seated, and each is told whose build is older (`hp:coop:version`), so
 * that one reloads. The room keeps the page it refused and seats it as soon as
 * it can: once the partner reloads onto its build, or leaves.
 */
export class RelayRoom {
  private readonly seats: (RelayClient | undefined)[] = [undefined, undefined];
  /** Whose each seat is, kept after they leave, so a reloaded page gets its own back. */
  private readonly keys: (string | undefined)[] = [undefined, undefined];
  /** The build each seat's page runs, as it said when it joined. */
  private readonly builds: (PageBuild | undefined)[] = [undefined, undefined];
  /** Pages refused for their build, with what they joined with, tried again whenever a seat changes. */
  /** Each seat's last round trip to the relay (ms), as its page reported it. */
  private readonly pings: (number | undefined)[] = [undefined, undefined];
  private readonly refused = new Map<RelayClient, Readonly<Record<string, unknown>>>();
  private readonly ready = [false, false];
  /** In the match: which seats' pages have loaded it. */
  private readonly inMatch = [false, false];
  private phase: 'lobby' | 'match' = 'lobby';
  private match: { readonly query: string; readonly label: string } | undefined;
  private run = 0;
  private readonly log: (text: string) => void;
  private readonly random: () => number;

  constructor(options: RelayRoomOptions = {}) {
    this.log = options.log ?? ((): void => undefined);
    this.random = options.random ?? Math.random;
  }

  /** Whether anyone holds a seat: a hosted room with none can be forgotten. */
  get empty(): boolean {
    return this.seats.every((seat) => seat === undefined);
  }

  /** A message from `client`; unknown events and malformed data are ignored. */
  receive(client: RelayClient, event: string, data: unknown): void {
    const fields = isRecord(data) ? data : {};
    switch (event) {
      case 'hp:coop:join':
        this.join(client, fields);
        return;
      case 'hp:coop:ready':
        this.setReady(client, fields.on === true);
        return;
      case 'hp:coop:setup':
        this.setup(client, fields);
        return;
      case 'hp:coop:launch':
        this.launch(client);
        return;
      case 'hp:coop:lobby':
        this.toLobby(client);
        return;
      case 'hp:coop:restart':
        if (this.seatOf(client) >= 0) {
          this.startRun();
        }
        return;
      case 'hp:coop:msg':
        this.pass(client, fields);
        return;
      case 'hp:coop:ping':
        this.pong(client, fields);
        return;
      default:
        return;
    }
  }

  /** `client`'s connection closed. A seat it no longer holds (taken back by its reload) is left alone. */
  leave(client: RelayClient): void {
    this.refused.delete(client);
    const seat = this.seatOf(client);
    if (seat < 0) {
      this.retryRefused();
      return;
    }
    this.seats[seat] = undefined;
    this.pings[seat] = undefined;
    this.inMatch[seat] = false;
    this.ready[seat] = false;
    this.log(`player ${seat + 1} left`);
    if (this.phase === 'lobby') {
      this.showLobby();
    } else {
      this.seats[1 - seat]?.send('hp:coop:left', {});
    }
    this.retryRefused();
  }

  /**
   * A page's heartbeat (`SocketTransport`): answered, so it knows the connection
   * is alive, with its own send time back (it times the round trip) and its
   * partner's last round trip (hosting plan step 6). Its own last one is kept for the partner.
   */
  private pong(client: RelayClient, data: Readonly<Record<string, unknown>>): void {
    const seat = this.seatOf(client);
    if (seat >= 0) {
      this.pings[seat] = latencyOf(data.ms);
    }
    const other = 1 - seat;
    const partner = seat >= 0 && this.seats[other] !== undefined ? this.pings[other] : undefined;
    const at = typeof data.at === 'number' && Number.isFinite(data.at) ? data.at : undefined;
    client.send('hp:coop:pong', { at, partner });
  }

  /** Seats the pages refused for their build that now can be (quietly: they were told once). */
  private retryRefused(): void {
    for (const [client, data] of [...this.refused]) {
      this.refused.delete(client);
      this.join(client, data, true);
    }
  }

  /** `retry`: a page refused for its build, tried again; refused again, it isn't told again. */
  private join(client: RelayClient, data: Readonly<Record<string, unknown>>, retry = false): void {
    if (this.seatOf(client) >= 0) {
      return;
    }
    this.refused.delete(client);
    const key = typeof data.key === 'string' ? data.key : undefined;
    const own = key === undefined ? -1 : this.keys.indexOf(key);
    // Its own seat (taken over if its old page hasn't let go yet), else an empty one,
    // one nobody has held first.
    const unclaimed = this.seats.findIndex(
      (seat, i) => seat === undefined && this.keys[i] === undefined,
    );
    const empty = this.seats.findIndex((seat) => seat === undefined);
    const seat = own >= 0 ? own : unclaimed >= 0 ? unclaimed : empty;
    if (seat < 0) {
      client.send('hp:coop:full', {});
      return;
    }
    const build = buildOf(data);
    if (!this.sameBuildAsPartner(seat, client, build, retry)) {
      this.refused.set(client, data);
      return;
    }
    this.builds[seat] = build;
    if (this.seats[seat] !== undefined) {
      this.log(`player ${seat + 1} reloaded`);
    }
    this.seats[seat] = client;
    this.keys[seat] = key;
    this.inMatch[seat] = false;
    client.send('hp:coop:seat', { seat: seat + 1, phase: this.phase });
    this.log(`player ${seat + 1} joined`);
    const query = typeof data.query === 'string' ? data.query : '';
    if (this.resumes(data.run, query)) {
      // Its connection dropped, not its page: it still has the run, so it carries on
      // (T-279). Both pages resend what the other hasn't confirmed.
      this.inMatch[seat] = true;
      const other = 1 - seat;
      client.send('hp:coop:resume', {
        run: this.run,
        partner: this.seats[other] !== undefined && this.inMatch[other] === true,
      });
      this.seats[other]?.send('hp:coop:back', {});
      this.log(`player ${seat + 1} back in run ${this.run}`);
    } else if (this.phase === 'lobby') {
      this.showLobby();
    } else {
      this.enterMatch(seat, query);
    }
    // A page refused for its build may fit beside this one.
    this.retryRefused();
  }

  /**
   * Whether a page joining `seat` with `build` runs the same build as the page in
   * the other seat (if any). If not, it isn't seated, and both are told whose is older.
   */
  private sameBuildAsPartner(
    seat: number,
    client: RelayClient,
    build: PageBuild,
    quiet: boolean,
  ): boolean {
    const other = 1 - seat;
    const theirs = this.builds[other];
    if (this.seats[other] === undefined || theirs === undefined || theirs.id === build.id) {
      return true;
    }
    if (quiet) {
      return false;
    }
    const yours: BuildAge =
      build.at > theirs.at ? 'newer' : build.at < theirs.at ? 'older' : 'different';
    client.send('hp:coop:version', { yours });
    this.seats[other]?.send('hp:coop:version', { yours: opposite(yours) });
    this.log(`player ${seat + 1} refused: build ${build.id}, partner's ${theirs.id}`);
    return false;
  }

  /** Whether a page joining with `run` comes back to the run under way, rather than loading the match afresh. */
  private resumes(run: unknown, query: string): boolean {
    return (
      this.phase === 'match' &&
      this.run > 0 &&
      run === this.run &&
      this.match !== undefined &&
      sameQuery(query, this.match.query)
    );
  }

  private setReady(client: RelayClient, on: boolean): void {
    const seat = this.seatOf(client);
    if (seat >= 0 && this.phase === 'lobby') {
      this.ready[seat] = on;
      this.showLobby();
    }
  }

  private setup(client: RelayClient, data: Readonly<Record<string, unknown>>): void {
    if (this.seatOf(client) !== 0 || this.phase !== 'lobby') {
      return;
    }
    if (typeof data.query === 'string' && typeof data.label === 'string') {
      this.match = { query: data.query, label: data.label };
      this.showLobby();
    }
  }

  /** Player 1's Start: with player 2 in and ready, both pages load the match. */
  private launch(client: RelayClient): void {
    const match = this.match;
    if (this.seatOf(client) !== 0 || this.phase !== 'lobby' || match === undefined) {
      return;
    }
    if (this.seats[1] === undefined || !this.ready[1]) {
      return;
    }
    this.phase = 'match';
    this.inMatch.fill(false);
    this.seats.forEach((seat) => seat?.send('hp:coop:launch', { query: match.query }));
    this.log(`match: ${match.label}`);
  }

  private toLobby(client: RelayClient): void {
    if (this.seatOf(client) < 0 || this.phase !== 'match') {
      return;
    }
    this.phase = 'lobby';
    this.ready.fill(false);
    this.inMatch.fill(false);
    this.showLobby();
    this.log('back to the lobby');
  }

  /** A message for the other page, passed on as it came. */
  private pass(client: RelayClient, data: Readonly<Record<string, unknown>>): void {
    const seat = this.seatOf(client);
    if (seat >= 0) {
      this.seats[1 - seat]?.send('hp:coop:msg', data);
    }
  }

  /** A page in the match phase: in it if it loaded the match's query, else told to load it. */
  private enterMatch(seat: number, query: string): void {
    if (this.match !== undefined && sameQuery(query, this.match.query)) {
      this.inMatch[seat] = true;
      this.startRun();
    } else {
      this.inMatch[seat] = false;
      this.seats[seat]?.send('hp:coop:launch', { query: this.match?.query ?? '' });
    }
  }

  private startRun(): void {
    const everyoneIn = this.seats.every((seat, i) => seat !== undefined && this.inMatch[i]);
    if (this.phase !== 'match' || !everyoneIn) {
      return;
    }
    this.run++;
    const seed = Math.floor(this.random() * 2 ** 31);
    this.seats.forEach((seat) => seat?.send('hp:coop:run', { run: this.run, seed }));
    this.log(`run ${this.run}, seed ${seed}`);
  }

  private showLobby(): void {
    const state: LobbyState = {
      players: this.seats.map((seat, i) => ({
        present: seat !== undefined,
        ready: this.ready[i] ?? false,
      })),
      match: this.match?.label,
    };
    this.seats.forEach((seat) => seat?.send('hp:coop:lobby', state));
  }

  private seatOf(client: RelayClient): number {
    return this.seats.indexOf(client);
  }
}

/** A page's build as it joined: the id it was stamped with and when it was built (`buildStamp`). */
interface PageBuild {
  readonly id: string;
  readonly at: number;
}

/** The longest build id kept: a stamp is about 20 characters; anything longer is cut, not trusted. */
const BUILD_ID_LENGTH = 64;

/** The build a join says it is; a page that says none (one built before the check) is build "". */
function buildOf(data: Readonly<Record<string, unknown>>): PageBuild {
  const id = typeof data.build === 'string' ? data.build.slice(0, BUILD_ID_LENGTH) : '';
  const at = typeof data.built === 'number' && Number.isFinite(data.built) ? data.built : 0;
  return { id, at };
}

/** The longest round trip a page may report (ms): anything else is noise or mischief. */
const MAX_LATENCY = 60_000;

function latencyOf(ms: unknown): number | undefined {
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 && ms <= MAX_LATENCY
    ? Math.round(ms)
    : undefined;
}

function opposite(age: BuildAge): BuildAge {
  return age === 'newer' ? 'older' : age === 'older' ? 'newer' : 'different';
}

function isRecord(data: unknown): data is Readonly<Record<string, unknown>> {
  return typeof data === 'object' && data !== null;
}

/** Two URL queries alike, with or without their "?". */
function sameQuery(a: string, b: string): boolean {
  return a.replace(/^\?/, '') === b.replace(/^\?/, '');
}
