import type { MenuChoice, MenuContent } from '../ui/MenuScreen';
import { DEBUG_PARAM_SPECS, type DebugParamSpec, type GameModeName } from './debugParams';
import { devQuery } from './devQuery';
import { SETTING_NAMES, settingValues, type Settings } from './settings';

/** A mode as the Play screen offers it: which options its match screen shows (names in `DEBUG_PARAM_SPECS`). */
export interface ModeEntry {
  readonly mode: GameModeName;
  readonly name: string;
  readonly about: string;
  readonly options: readonly string[];
}

/**
 * The modes on the Play screen, in order (menus plan). Dev and playtest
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

/** The main menu's items. */
export const MAIN_ITEMS = ['Play', 'Store', 'Settings'] as const;

const BACK = 'Back';
const START = 'Start';

/** What a choice on the title menus asks the app to do. */
export type TitleAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'store' }
  /** Reload into a match with this query (the URL's other options kept). */
  | { readonly kind: 'start'; readonly query: string }
  /** Settings were changed: save these and reload, so they take effect. */
  | { readonly kind: 'settings'; readonly settings: Settings };

type Screen =
  | { readonly kind: 'main' }
  | { readonly kind: 'modes' }
  | { readonly kind: 'setup'; readonly entry: ModeEntry }
  | { readonly kind: 'settings' };

const NONE: TitleAction = { kind: 'none' };

/**
 * The title's menus (menus plan, step 1): the main menu, the Play screen's
 * modes, and a mode's match options. Pure: the app shows `content` and hands
 * it the menu's choices; Start returns the query to reload with (T-276).
 */
export class TitleMenus {
  private screen: Screen = { kind: 'main' };
  private readonly values: Record<string, string>;
  private readonly settings: Record<string, string>;
  /** Whether Settings changed anything since it was opened. */
  private settingsChanged = false;

  /** `values`: every option as the URL has it now (`currentDevValues`); the match screens start from them. */
  constructor(
    values: Readonly<Record<string, string>>,
    /** What Settings saved (menus plan D4). */
    settings: Settings = {},
    private readonly specs: readonly DebugParamSpec[] = DEBUG_PARAM_SPECS,
  ) {
    this.values = { ...values };
    this.settings = { ...settings };
  }

  /** What the menu shows now; `selected` keeps the highlight on a row (after a change), else the screen's first choice. */
  content(selected?: number): MenuContent {
    switch (this.screen.kind) {
      case 'main':
        return { title: 'HARDPOINT', items: MAIN_ITEMS, selected: selected ?? 0 };
      case 'modes':
        return {
          title: 'PLAY',
          lines: ['Choose a mode'],
          items: [...MODE_ENTRIES.map((entry) => entry.name), BACK],
          selected: selected ?? 0,
        };
      case 'settings':
        return {
          title: 'SETTINGS',
          lines: ['Left / right: change · they apply when you leave (the page reloads)'],
          items: [...SETTING_NAMES.map((name) => this.settingChoice(name)), BACK],
          selected: selected ?? 0,
        };
      case 'setup': {
        const { entry } = this.screen;
        return {
          title: entry.name.toUpperCase(),
          lines: [entry.about, ...(entry.options.length > 0 ? ['Left / right: change'] : [])],
          items: [...entry.options.map((name) => this.choice(name)), START, BACK],
          selected: selected ?? entry.options.length, // Start first: Enter twice plays
        };
      }
    }
  }

  /** Enter, or a click, on item `index`. */
  choose(index: number): TitleAction {
    switch (this.screen.kind) {
      case 'main':
        if (MAIN_ITEMS[index] === 'Play') {
          this.screen = { kind: 'modes' };
        } else if (MAIN_ITEMS[index] === 'Settings') {
          this.screen = { kind: 'settings' };
          this.settingsChanged = false;
        }
        return MAIN_ITEMS[index] === 'Store' ? { kind: 'store' } : NONE;
      case 'settings':
        return index === SETTING_NAMES.length ? this.leaveSettings() : NONE;
      case 'modes': {
        const entry = MODE_ENTRIES[index];
        this.screen = entry === undefined ? { kind: 'main' } : { kind: 'setup', entry };
        return NONE;
      }
      case 'setup': {
        const { entry } = this.screen;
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

  /** Back to the main menu (the title shown again: after a run, or from the store). */
  toMain(): void {
    this.screen = { kind: 'main' };
  }

  /** Esc: one screen back, and what that asks for; undefined on the main menu (nothing to go back to). */
  back(): TitleAction | undefined {
    switch (this.screen.kind) {
      case 'main':
        return undefined;
      case 'settings':
        return this.leaveSettings();
      case 'setup':
        this.screen = { kind: 'modes' };
        return NONE;
      case 'modes':
        this.screen = { kind: 'main' };
        return NONE;
    }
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
   * drive are the sandbox's only.
   */
  private query(entry: ModeEntry): string {
    const sandbox = entry.mode === 'sandbox';
    return devQuery(
      {
        ...this.values,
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
