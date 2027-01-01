import type { MenuCard, MenuChoice, MenuContent } from '../ui/MenuScreen';
import { mapCards, mapDetails, type MapCard } from './mapCards';
import type { LobbyState } from './coop/LobbyState';
import { DEBUG_PARAM_SPECS, type DebugParamSpec, type GameModeName } from './debugParams';
import { devQuery } from './devQuery';
import { SETTING_NAMES, settingValues, type Settings } from './settings';
import { isCode, readCode, ROOM_CODE } from './coop/roomCode';
import { controlsContent } from './controlsMenu';
import { creditsContent } from './credits';
import { STATS_PAGES, type StatsPage } from './playerStatsMenu';
import { PAD_SCHEMES, type PadScheme } from '../input/bindings';

/** A mode as the Solo screen offers it: which options its match screen shows (names in `DEBUG_PARAM_SPECS`). */
export interface ModeEntry {
  readonly mode: GameModeName;
  readonly name: string;
  readonly about: string;
  readonly options: readonly string[];
}

/**
 * The modes on the Solo screen, in order (menus plan). Dev and playtest
 * options stay in the dev panel; only these are chosen here.
 */
export const MODE_ENTRIES: readonly ModeEntry[] = [
  {
    mode: 'waves',
    name: 'Wave survival',
    about: 'Hold one arena against waves that grow harder, with a checkpoint every fifth',
    options: ['map', 'allies'],
  },
  {
    mode: 'campaign',
    name: 'Campaign',
    about: 'Take a floor of big rooms, five waves each; a card after every room',
    options: ['doors', 'allies'],
  },
  {
    mode: 'rooms',
    name: 'Rooms',
    about: 'Clear a floor of connected rooms, their enemies waiting inside',
    options: [],
  },
  {
    mode: 'sandbox',
    name: 'Sandbox',
    about: 'Try every weapon on hunters, squads and still targets (the playground is on)',
    options: ['enemies', 'infantry', 'squad', 'dummies', 'chassis'],
  },
];

/** The option the map browser picks, shown as a row that opens it rather than a choice. */
const MAP_OPTION = 'map';

/** How many map cards a row of the browser holds. */
const MAP_COLUMNS = 5;

/** The modes two players can play together (`coopParams`): the lobby offers only these. */
const COOP_MODES: readonly GameModeName[] = ['waves', 'campaign'];

/** Shorter names than the dev panel's, where the mode already says what they're for. */
const MENU_LABELS: Readonly<Record<string, string>> = {
  map: 'Map',
  doors: 'Doors',
  enemies: 'Hunters',
  infantry: 'Squads',
  squad: 'Squad kind',
  chassis: 'Vehicle',
};

/** Settings' names where the dev panel's are long. */
const SETTING_LABELS: Readonly<Record<string, string>> = {
  res: 'Resolution',
  silhouette: 'Silhouettes',
  hitstop: 'Hit-stop',
  pad: 'Pad scheme',
  view: 'Camera',
};

/** What low quality makes the settings it covers (`readDebugParams`), so Settings shows them as they are. */
const LOW_QUALITY: Readonly<Record<string, string>> = { res: '1', shadows: 'off', bloom: 'off' };

/** The main menu's items (garage plan step 1), in order; Multiplayer only where there is a way to play it. */
const MAIN = {
  solo: 'Solo',
  multiplayer: 'Multiplayer',
  garage: 'Garage',
  challenges: 'Challenges',
  stats: 'Player stats',
  controls: 'Controls',
  settings: 'Settings',
  credits: 'Credits',
} as const;

/**
 * How two can play here: by room code on the hosted site, through the dev
 * server's one lobby on a home network, or not at all (a build with no relay).
 */
export type Multiplayer = 'rooms' | 'lan' | 'none';

/** The Multiplayer screen's items, and the Join screen's (hosted site). */
const COOP_ITEMS = { host: 'Host', join: 'Join' } as const;

const BACK = 'Back';
const START = 'Start';
/** A lobby match screen's last word: the match is set, and the lobby shows it. */
const DONE = 'Done';

/** The lobby's items (menus plan D6): player 1 sets the match and starts it, player 2 says ready. */
const LOBBY = {
  match: 'Match',
  start: 'Start',
  ready: 'Ready',
  notReady: 'Not ready',
  garage: 'Garage',
  settings: 'Settings',
  copyLink: 'Copy link',
  leave: 'Leave',
} as const;

/**
 * The lobby's ping line: this page's round trip to the relay and its partner's.
 * Each machine's input reaches the other in about half the two added together.
 */
function pingLine(view: LobbyView, partnerIn: boolean): string[] {
  if (view.ping === undefined) {
    return [];
  }
  const partner = view.ping.partner;
  const theirs =
    partnerIn && partner !== undefined ? ` · player ${view.seat === 1 ? 2 : 1} ${partner} ms` : '';
  return [`Ping: you ${view.ping.you} ms${theirs}`];
}

/** The co-op lobby as this page sees it: its seat, and what the relay last said. */
export interface LobbyView {
  readonly seat: number;
  readonly state: LobbyState | undefined;
  /** Hosted co-op: the room's code, shown with Copy link and Leave (hosting plan step 4). */
  readonly room?: string;
  /** Hosted co-op: each page's round trip to the relay (ms), once timed (hosting plan step 6). */
  readonly ping?: { readonly you: number; readonly partner: number | undefined };
}

/** What a choice on the title menus asks the app to do. */
export type TitleAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'garage' }
  /** Reload into a match with this query (the URL's other options kept). */
  | { readonly kind: 'start'; readonly query: string }
  /** Settings were changed: save these and reload, so they take effect. */
  | { readonly kind: 'settings'; readonly settings: Settings }
  /** Lobby, player 2: ready or not. */
  | { readonly kind: 'ready'; readonly on: boolean }
  /** Lobby, player 1: the match is set: its query, and in words for player 2. */
  | { readonly kind: 'setup'; readonly query: string; readonly label: string }
  /** Lobby, player 1: Start, player 2 being ready. */
  | { readonly kind: 'launch' }
  /** Hosted co-op: make a room and open its lobby. */
  | { readonly kind: 'host' }
  /** Hosted co-op: open the lobby of room `code`, once the relay says it exists. */
  | { readonly kind: 'join'; readonly code: string }
  /** Hosted lobby: copy the link that opens this room. */
  | { readonly kind: 'copyLink' }
  /** Home network: open the dev server's lobby. */
  | { readonly kind: 'lan' }
  /** Lobby: leave it for the main menu. */
  | { readonly kind: 'leave' };

type Screen =
  | { readonly kind: 'main' }
  | { readonly kind: 'modes' }
  | { readonly kind: 'setup'; readonly entry: ModeEntry }
  /** The map browser (menus plan step 5), opened from a mode's Map row. */
  | { readonly kind: 'maps'; readonly entry: ModeEntry }
  | { readonly kind: 'settings' }
  /** Hosted site: Host or Join. */
  | { readonly kind: 'coop' }
  /** Hosted site: typing the code of a room to join. */
  | { readonly kind: 'join' }
  /** Player stats, on one of its pages (player stats plan). */
  | { readonly kind: 'stats'; readonly page: StatsPage }
  /** Goals that pay stars (garage plan step 6). */
  | { readonly kind: 'challenges' }
  /** Keys and buttons (garage plan step 1). */
  | { readonly kind: 'controls' }
  /** Who made the models and engines (hosting plan step 5). */
  | { readonly kind: 'credits' };

const NONE: TitleAction = { kind: 'none' };

/**
 * The title's menus (menus plan, step 1): the main menu, the Solo screen's
 * modes, and a mode's match options. Pure: the app shows `content` and hands
 * it the menu's choices; Start returns the query to reload with (T-276).
 */
export class TitleMenus {
  private screen: Screen = { kind: 'main' };
  private readonly values: Record<string, string>;
  private readonly settings: Record<string, string>;
  /** Whether Settings changed anything since it was opened. */
  private settingsChanged = false;
  /** Co-op: the lobby replaces the main menu. */
  private lobbyView: LobbyView | undefined;
  /** Co-op, player 1: the match chosen (the URL's mode until then). */
  private matchEntry: ModeEntry;
  /** The map browser's cards, made when first shown (the generated one takes a moment). */
  private cards: MapCard[] | undefined;
  /** Join: the code typed so far. */
  private code = '';
  /** A line the app has for the screen up now (a room that couldn't be made, a link copied); gone when the screen changes. */
  private noteText: string | undefined;
  /** Which build this page runs, and whether it is the latest (`versionLine`), under the main menu's title. */
  private version: string | undefined;
  private stars: number | undefined;
  /** A tip under the main menu's title (Safari on a phone: how to lose its bars). */
  private tip: string | undefined;
  /** The Player stats page as it stands, from the app, which has the save and the pictures. */
  private stats: (page: StatsPage, back: string, selected?: number) => MenuContent = () => ({
    title: 'PLAYER STATS',
    items: [...STATS_PAGES, BACK],
  });

  /** The Challenges page, from the app, which has the saves. */
  private challenges: (back: string) => MenuContent = () => ({
    title: 'CHALLENGES',
    items: [BACK],
  });
  /** Your best on a map, for its card, from the app; undefined with none. */
  private mapBest: (map: string) => string | undefined = () => undefined;

  /** `values`: every option as the URL has it now (`currentDevValues`); the match screens start from them. */
  constructor(
    values: Readonly<Record<string, string>>,
    /** What Settings saved (menus plan D4). */
    settings: Settings = {},
    private readonly specs: readonly DebugParamSpec[] = DEBUG_PARAM_SPECS,
    /** A map's picture for its card (drawn by the UI; none in tests). */
    private readonly mapPicture: (card: MapCard) => string = () => '',
    /** What the main menu's Multiplayer opens. */
    private readonly multiplayer: Multiplayer = 'none',
    /** The pad layout in use, for the Controls screen. */
    private readonly padScheme: () => PadScheme = () => PAD_SCHEMES.triggers,
    /** On a phone: Controls shows the touch ones. */
    private readonly touch = false,
  ) {
    this.values = { ...values };
    this.settings = { ...settings };
    this.matchEntry =
      MODE_ENTRIES.find((entry) => entry.mode === values.mode && COOP_MODES.includes(entry.mode)) ??
      (MODE_ENTRIES[0] as ModeEntry);
  }

  /** Which screen is up, so a choice that leaves it there can keep the highlight. */
  get screenKind(): Screen['kind'] {
    return this.screen.kind;
  }

  /** A setting changed and saved elsewhere (pause → Settings), so this copy keeps up. */
  keepSetting(name: string, value: string): void {
    this.settings[name] = value;
  }

  /** A line for the screen up now, from the app: why Host or Join didn't work, or that the link was copied. */
  note(text: string | undefined): void {
    this.noteText = text;
  }

  /** The stars to spend, shown on the main menu. */
  setStars(stars: number): void {
    this.stars = stars;
  }

  /** A tip for this kind of page, from the app. */
  setTip(text: string): void {
    this.tip = text;
  }

  /** The main menu's version line, from the app. */
  setVersion(text: string): void {
    this.version = text;
  }

  /** What the Player stats page shows, from the app; asked each time it is drawn. */
  setStats(content: (page: StatsPage, back: string, selected?: number) => MenuContent): void {
    this.stats = content;
  }

  /** What the Challenges page shows and each map's best, from the app; asked each time they are drawn. */
  setProgress(
    challenges: (back: string) => MenuContent,
    mapBest: (map: string) => string | undefined,
  ): void {
    this.challenges = challenges;
    this.mapBest = mapBest;
  }

  /** Join: what is in the code field now; returns it as kept (capitals, the alphabet only, a pasted link's code). */
  type(text: string): string {
    this.code = readCode(text);
    this.noteText = undefined;
    return this.code;
  }

  /** Co-op: show the lobby as the relay says it stands, in place of the main menu. */
  setLobby(view: LobbyView): void {
    this.lobbyView = view;
  }

  /** Co-op, player 1: the match as it is chosen now, for the relay (sent as the lobby opens). */
  matchSetup(): { readonly query: string; readonly label: string } {
    return { query: this.query(this.matchEntry), label: this.matchLabel(this.matchEntry) };
  }

  /** What the menu shows now; `selected` keeps the highlight on a row (after a change), else the screen's first choice. */
  content(selected?: number): MenuContent {
    switch (this.screen.kind) {
      case 'main':
        return this.lobbyView === undefined
          ? {
              title: 'HARDPOINT',
              side: true,
              lines: [
                ...(this.stars === undefined ? [] : [`${this.stars} ★`]),
                ...(this.version === undefined ? [] : [this.version]),
                ...(this.tip === undefined ? [] : [this.tip]),
                ...this.noted(),
              ],
              items: this.mainItems(),
              selected: selected ?? 0,
            }
          : this.lobbyContent(this.lobbyView, selected);
      case 'coop':
        return {
          title: 'MULTIPLAYER',
          side: this.lobbyView === undefined,
          lines: [
            'Two players, over the internet',
            'Host: make a room and send its link · Join: type the code you were sent',
            ...this.noted(),
          ],
          items: [COOP_ITEMS.host, COOP_ITEMS.join, BACK],
          selected: selected ?? 0,
        };
      case 'stats':
        return this.stats(this.screen.page, BACK, selected);
      case 'challenges':
        return this.challenges(BACK);
      case 'controls':
        return controlsContent(this.padScheme(), BACK, this.touch);
      case 'credits':
        return creditsContent(BACK);
      case 'join':
        return {
          title: 'JOIN',
          side: this.lobbyView === undefined,
          lines: ['Type the room code, or paste the link', ...this.noted()],
          field: { value: this.code, placeholder: 'K7MP3Q', length: ROOM_CODE.length },
          items: [COOP_ITEMS.join, BACK],
          selected: selected ?? 0,
        };
      case 'modes':
        return {
          title: this.lobbyView === undefined ? 'SOLO' : 'MATCH',
          side: this.lobbyView === undefined,
          lines: ['Choose a mode'],
          items: [...this.modes().map((entry) => entry.name), BACK],
          selected: selected ?? 0,
        };
      case 'settings':
        return {
          title: 'SETTINGS',
          side: this.lobbyView === undefined,
          lines: ['Left / right: change · they apply when you leave (the page reloads)'],
          items: [...SETTING_NAMES.map((name) => this.settingChoice(name)), BACK],
          selected: selected ?? 0,
        };
      case 'maps': {
        const cards = this.mapList();
        const current = cards.findIndex((card) => card.id === this.mapValue());
        return {
          title: 'MAPS',
          lines: ['Arrows: choose · Enter: play on it'],
          items: [
            ...cards.map((card): MenuCard => {
              const note = this.mapBest(card.id);
              return {
                label: card.name,
                picture: this.mapPicture(card),
                ...(note === undefined ? {} : { note }),
              };
            }),
            BACK,
          ],
          hints: cards.map(mapDetails),
          columns: MAP_COLUMNS,
          selected: selected ?? Math.max(0, current),
        };
      }
      case 'setup': {
        const { entry } = this.screen;
        return {
          title: entry.name.toUpperCase(),
          side: this.lobbyView === undefined,
          lines: [entry.about, ...(entry.options.length > 0 ? ['Left / right: change'] : [])],
          items: [
            ...entry.options.map((name) =>
              name === MAP_OPTION ? this.mapRow() : this.choice(name),
            ),
            this.lobbyView === undefined ? START : DONE,
            BACK,
          ],
          selected: selected ?? entry.options.length, // Start first: Enter twice plays
        };
      }
    }
  }

  /** Enter, or a click, on item `index`. */
  choose(index: number): TitleAction {
    switch (this.screen.kind) {
      case 'main':
        if (this.lobbyView !== undefined) {
          return this.chooseInLobby(this.lobbyView, index);
        }
        return this.chooseOnMain(index);
      case 'coop':
        if (index === 0) {
          return { kind: 'host' };
        }
        if (index === 1) {
          this.code = '';
          this.go({ kind: 'join' });
        } else {
          this.go({ kind: 'main' });
        }
        return NONE;
      case 'stats': {
        const page = STATS_PAGES[index];
        this.go(page === undefined ? { kind: 'main' } : { kind: 'stats', page });
        return NONE;
      }
      case 'challenges':
      case 'controls':
      case 'credits':
        this.go({ kind: 'main' });
        return NONE;
      case 'join':
        if (index === 0) {
          if (isCode(this.code)) {
            return { kind: 'join', code: this.code };
          }
          this.noteText = `A room code is ${ROOM_CODE.length} characters`;
          return NONE;
        }
        this.go({ kind: 'coop' });
        return NONE;
      case 'settings':
        return index === SETTING_NAMES.length ? this.leaveSettings() : NONE;
      case 'modes': {
        const entry = this.modes()[index];
        this.screen = entry === undefined ? { kind: 'main' } : { kind: 'setup', entry };
        return NONE;
      }
      case 'maps': {
        const card = this.mapList()[index];
        if (card !== undefined) {
          this.values[MAP_OPTION] = card.id;
        }
        this.screen = { kind: 'setup', entry: this.screen.entry };
        return NONE;
      }
      case 'setup': {
        const { entry } = this.screen;
        if (entry.options[index] === MAP_OPTION) {
          this.screen = { kind: 'maps', entry };
          return NONE;
        }
        if (index === entry.options.length && this.lobbyView !== undefined) {
          this.matchEntry = entry;
          this.screen = { kind: 'main' };
          return { kind: 'setup', ...this.matchSetup() };
        }
        if (index === entry.options.length) {
          return { kind: 'start', query: this.query(entry) };
        }
        if (index === entry.options.length + 1) {
          this.screen = { kind: 'modes' };
        }
        return NONE;
      }
    }
  }

  /** Left / right on item `index`: the next or previous value of that option. */
  step(index: number, step: 1 | -1): void {
    if (this.screen.kind === 'settings') {
      const name = SETTING_NAMES[index];
      const values = name === undefined ? [] : settingValues(name, this.specs);
      if (name !== undefined && values.length > 0) {
        const at = Math.max(0, values.indexOf(this.settingOf(name)));
        this.settings[name] = values[(at + step + values.length) % values.length] ?? '';
        this.settingsChanged = true;
      }
      return;
    }
    if (this.screen.kind !== 'setup') {
      return;
    }
    const name = this.screen.entry.options[index];
    const values = name === undefined ? [] : this.optionValues(name);
    if (name === undefined || values.length === 0) {
      return;
    }
    const at = Math.max(0, values.indexOf(this.values[name] ?? ''));
    this.values[name] = values[(at + step + values.length) % values.length] ?? '';
  }

  /** Back to the main menu (the title shown again: after a run, or from the garage). */
  toMain(): void {
    this.screen = { kind: 'main' };
  }

  /** Esc: one screen back, and what that asks for; undefined on the main menu (nothing to go back to). */
  back(): TitleAction | undefined {
    switch (this.screen.kind) {
      case 'main':
        return undefined;
      case 'coop':
      case 'stats':
      case 'challenges':
      case 'controls':
      case 'credits':
        this.go({ kind: 'main' });
        return NONE;
      case 'join':
        this.go({ kind: 'coop' });
        return NONE;
      case 'settings':
        return this.leaveSettings();
      case 'setup':
        this.screen = { kind: 'modes' };
        return NONE;
      case 'maps':
        this.screen = { kind: 'setup', entry: this.screen.entry };
        return NONE;
      case 'modes':
        this.screen = { kind: 'main' };
        return NONE;
    }
  }

  private mainItems(): readonly string[] {
    const items = Object.values(MAIN);
    return this.multiplayer === 'none' ? items.filter((item) => item !== MAIN.multiplayer) : items;
  }

  private chooseOnMain(index: number): TitleAction {
    switch (this.mainItems()[index]) {
      case MAIN.solo:
        this.go({ kind: 'modes' });
        return NONE;
      case MAIN.multiplayer:
        if (this.multiplayer === 'lan') {
          return { kind: 'lan' };
        }
        this.go({ kind: 'coop' });
        return NONE;
      case MAIN.garage:
        return { kind: 'garage' };
      case MAIN.stats:
        this.go({ kind: 'stats', page: STATS_PAGES[0] });
        return NONE;
      case MAIN.challenges:
        this.go({ kind: 'challenges' });
        return NONE;
      case MAIN.controls:
        this.go({ kind: 'controls' });
        return NONE;
      case MAIN.settings:
        this.go({ kind: 'settings' });
        this.settingsChanged = false;
        return NONE;
      case MAIN.credits:
        this.go({ kind: 'credits' });
        return NONE;
      default:
        return NONE;
    }
  }

  /** To another screen: the note was for the one left. */
  private go(screen: Screen): void {
    this.screen = screen;
    this.noteText = undefined;
  }

  private noted(): string[] {
    return this.noteText === undefined ? [] : [this.noteText];
  }

  /** The modes the Solo (or lobby's Match) screen lists. */
  private modes(): readonly ModeEntry[] {
    return this.lobbyView === undefined
      ? MODE_ENTRIES
      : MODE_ENTRIES.filter((entry) => COOP_MODES.includes(entry.mode));
  }

  private lobbyItems(view: LobbyView): string[] {
    const ready = view.state?.players[1]?.ready === true;
    const first =
      view.seat === 1 ? [LOBBY.match, LOBBY.start] : [ready ? LOBBY.notReady : LOBBY.ready];
    const room = view.room === undefined ? [] : [LOBBY.copyLink];
    return [...first, ...room, LOBBY.garage, LOBBY.settings, LOBBY.leave];
  }

  private lobbyContent(view: LobbyView, selected: number | undefined): MenuContent {
    const players = view.state?.players ?? [];
    const partnerIn = players[1]?.present === true;
    const partnerReady = players[1]?.ready === true;
    const you = (seat: number): string => (seat === view.seat ? ' (you)' : '');
    const match =
      view.seat === 1
        ? this.matchLabel(this.matchEntry)
        : (view.state?.match ?? 'player 1 is choosing');
    const second = !partnerIn ? 'not here yet' : partnerReady ? 'ready' : 'not ready';
    const next =
      view.seat !== 1
        ? 'Player 1 starts the match'
        : !partnerIn
          ? view.room === undefined
            ? 'Waiting for player 2: on their Mac, the same address, then Multiplayer'
            : 'Waiting for player 2: send them the link (Copy link) or the code'
          : partnerReady
            ? 'Both ready: Start'
            : 'Start once player 2 is ready';
    return {
      title: 'CO-OP LOBBY',
      side: true, // the battle shows beside it, as on the main menu
      lines: [
        ...(view.room === undefined ? [] : [`Room: ${view.room}`]),
        `Match: ${match}`,
        `Player 1${you(1)}: here`,
        `Player 2${you(2)}: ${second}`,
        ...pingLine(view, partnerIn),
        next,
        ...this.noted(),
      ],
      items: this.lobbyItems(view),
      selected: selected ?? 0,
    };
  }

  private chooseInLobby(view: LobbyView, index: number): TitleAction {
    switch (this.lobbyItems(view)[index]) {
      case LOBBY.match:
        this.screen = { kind: 'modes' };
        return NONE;
      case LOBBY.start:
        return view.state?.players[1]?.ready === true ? { kind: 'launch' } : NONE;
      case LOBBY.ready:
        return { kind: 'ready', on: true };
      case LOBBY.notReady:
        return { kind: 'ready', on: false };
      case LOBBY.garage:
        return { kind: 'garage' };
      case LOBBY.settings:
        this.screen = { kind: 'settings' };
        this.settingsChanged = false;
        return NONE;
      case LOBBY.copyLink:
        return { kind: 'copyLink' };
      case LOBBY.leave:
        return { kind: 'leave' };
      default:
        return NONE;
    }
  }

  /** The maps on offer: co-op's own arena first in the lobby, else generated cover. */
  private mapList(): MapCard[] {
    this.cards ??= mapCards(this.lobbyView !== undefined);
    return this.cards;
  }

  private mapValue(): string {
    return this.values[MAP_OPTION] || 'generated';
  }

  /** The Map row: the map chosen, opening the browser. */
  private mapRow(): string {
    return `Map: ${this.mapName()} ▸`;
  }

  private mapName(): string {
    return this.mapList().find((card) => card.id === this.mapValue())?.name ?? this.mapValue();
  }

  /** A match in words: its mode and its options ("Campaign · Doors: open · Allies: on"). */
  private matchLabel(entry: ModeEntry): string {
    const options = entry.options.map((name) => {
      if (name === MAP_OPTION) {
        return `Map: ${this.mapName()}`;
      }
      const { label, value } = this.choice(name);
      return `${label}: ${value}`;
    });
    return [entry.name, ...options].join(' · ');
  }

  private leaveSettings(): TitleAction {
    this.screen = { kind: 'main' };
    return this.settingsChanged ? { kind: 'settings', settings: { ...this.settings } } : NONE;
  }

  /** A setting as saved, or what it is with nothing saved: low quality's value, else the option's default. */
  private settingOf(name: string): string {
    const saved = this.settings[name];
    if (saved !== undefined) {
      return saved;
    }
    const low = this.settings.quality === 'low' ? LOW_QUALITY[name] : undefined;
    return low ?? this.specs.find((spec) => spec.name === name)?.default ?? '';
  }

  private settingChoice(name: string): MenuChoice {
    const spec = this.specs.find((candidate) => candidate.name === name);
    const value = this.settingOf(name);
    const shown = spec?.kind === 'choice' ? (spec.optionLabels?.[value] ?? value) : value;
    return { label: SETTING_LABELS[name] ?? spec?.label ?? name, value: shown };
  }

  /**
   * The query for a match: the URL's options as they are, with this mode and
   * its chosen options. The playground follows the mode: on for the sandbox,
   * off otherwise (turn it on from the dev panel); the enemies' vehicles to
   * drive are the sandbox's only. In the co-op lobby, without the settings.
   */
  private query(entry: ModeEntry): string {
    const sandbox = entry.mode === 'sandbox';
    // Co-op: both pages load player 1's match, so each Mac's own settings stay out of it (T-277).
    const own =
      this.lobbyView === undefined
        ? {}
        : Object.fromEntries(SETTING_NAMES.map((name) => [name, '']));
    return devQuery(
      {
        ...this.values,
        ...own,
        mode: entry.mode,
        arsenal: sandbox ? 'on' : 'off',
        ...(sandbox ? {} : { chassis: 'tank' }),
      },
      this.specs,
    );
  }

  private choice(name: string): MenuChoice {
    const spec = this.specs.find((candidate) => candidate.name === name);
    const value = this.values[name] ?? spec?.default ?? '';
    const shown = spec?.kind === 'choice' ? (spec.optionLabels?.[value] ?? value) : value;
    return { label: MENU_LABELS[name] ?? spec?.label ?? name, value: shown };
  }

  private optionValues(name: string): readonly string[] {
    const spec = this.specs.find((candidate) => candidate.name === name);
    if (spec === undefined) {
      return [];
    }
    if (spec.kind === 'toggle') {
      return ['on', 'off'];
    }
    return spec.kind === 'choice' ? spec.options.filter((option) => option !== '') : [];
  }
}
