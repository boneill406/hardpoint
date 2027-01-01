import type { PadScheme } from '../input/bindings';
import type { MenuChoice, MenuContent } from '../ui/MenuScreen';
import { controlsContent } from './controlsMenu';

/** The settings that change at once, without the page reloading (names in `SETTING_NAMES`). */
export const LIVE_SETTINGS = ['shake', 'hitstop', 'assist'] as const;
export type LiveSetting = (typeof LIVE_SETTINGS)[number];

const LIVE_LABELS: Readonly<Record<LiveSetting, string>> = {
  shake: 'Shake',
  hitstop: 'Hit-stop',
  assist: 'Aim assist',
};

const LIVE_HINTS: Readonly<Record<LiveSetting, string>> = {
  shake: 'The camera shakes when you fire, are hit or destroy something close',
  hitstop: 'A split-second freeze when you destroy a tank',
  assist:
    'Controller, overhead view: your aim is drawn to enemies. Chase view: lobbed shots lock onto them',
};

type Screen = 'main' | 'settings' | 'controls' | 'crosshair';

/** What a choice on the pause menu asks the app to do. */
export type PauseAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'resume' }
  | { readonly kind: 'restart' }
  /** The title, or in co-op the lobby. */
  | { readonly kind: 'title' }
  | { readonly kind: 'setting'; readonly name: LiveSetting; readonly on: boolean };

const NONE: PauseAction = { kind: 'none' };
const BACK = 'Back';
const PAUSE = {
  resume: 'Resume',
  restart: 'Restart',
  settings: 'Settings',
  crosshair: 'Crosshair',
  controls: 'Controls',
} as const;

/** How this run is paused: which pad scheme it plays with, and whether two play it. */
export interface PauseOptions {
  readonly scheme: () => PadScheme;
  /** Co-op leaves for the lobby, and has no hit-stop (it would hold one machine's game). */
  readonly coop: boolean;
  /** Trying a weapon from the Garage: leaves back to it. */
  readonly trying?: boolean;
  /** On a phone: Controls shows the touch ones. */
  readonly touch?: boolean;
}

/**
 * The pause menu and its screens (garage plan step 1): settings that can
 * change mid-run, the crosshair, the controls. Pure, like `TitleMenus`: the
 * app shows `content` and carries out what a choice returns. The other
 * settings are read as the page starts, so they stay on the main menu.
 */
export class PauseMenus {
  private screen: Screen = 'main';
  private readonly on: Record<LiveSetting, boolean>;

  constructor(
    private readonly options: PauseOptions,
    on: Readonly<Record<LiveSetting, boolean>>,
  ) {
    this.on = { ...on };
  }

  /** Whether the crosshair editor belongs on screen. */
  get editingCrosshair(): boolean {
    return this.screen === 'crosshair';
  }

  /** Paused anew, or resumed: back to the first screen. */
  reset(): void {
    this.screen = 'main';
  }

  content(selected = 0): MenuContent {
    switch (this.screen) {
      case 'main':
        return { title: 'PAUSED', items: this.mainItems(), selected };
      case 'settings':
        return {
          title: 'SETTINGS',
          lines: ['Left / right: change · graphics and the rest: main menu → Settings'],
          items: [...this.settings().map((name) => this.choice(name)), BACK],
          hints: this.settings().map((name) => LIVE_HINTS[name]),
          selected,
        };
      case 'controls':
        return controlsContent(this.options.scheme(), BACK, this.options.touch);
      case 'crosshair':
        return {
          title: 'CROSSHAIR',
          lines: ['Change it in the panel on the right; it is saved as you go'],
          items: [BACK],
          selected,
        };
    }
  }

  /** Enter, or a click, on item `index`. */
  choose(index: number): PauseAction {
    if (this.screen !== 'main') {
      if (this.content().items[index] === BACK) {
        this.reset();
      }
      return NONE;
    }
    switch (this.mainItems()[index]) {
      case PAUSE.resume:
        return { kind: 'resume' };
      case PAUSE.restart:
        return { kind: 'restart' };
      case PAUSE.settings:
        this.screen = 'settings';
        return NONE;
      case PAUSE.crosshair:
        this.screen = 'crosshair';
        return NONE;
      case PAUSE.controls:
        this.screen = 'controls';
        return NONE;
      default:
        return { kind: 'title' };
    }
  }

  /** Left / right on item `index`: turns that setting on or off. */
  step(index: number): PauseAction {
    const name = this.screen === 'settings' ? this.settings()[index] : undefined;
    if (name === undefined) {
      return NONE;
    }
    this.on[name] = !this.on[name];
    return { kind: 'setting', name, on: this.on[name] };
  }

  /** Esc or B: a screen back, or from the first one, play on. */
  back(): PauseAction {
    if (this.screen === 'main') {
      return { kind: 'resume' };
    }
    this.reset();
    return NONE;
  }

  private mainItems(): string[] {
    const { coop, trying } = this.options;
    const leave = coop ? 'Lobby' : trying === true ? 'Back to the Garage' : 'Title';
    return [PAUSE.resume, PAUSE.restart, PAUSE.settings, PAUSE.crosshair, PAUSE.controls, leave];
  }

  private settings(): readonly LiveSetting[] {
    return this.options.coop ? LIVE_SETTINGS.filter((name) => name !== 'hitstop') : LIVE_SETTINGS;
  }

  private choice(name: LiveSetting): MenuChoice {
    return { label: LIVE_LABELS[name], value: this.on[name] ? 'on' : 'off' };
  }
}
