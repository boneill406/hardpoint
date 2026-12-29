import { TEST_PANEL_KEY } from '../input/bindings';
import type { PlaytestLink } from '../app/playtestLinks';
import { LOOKS, type Look } from '../render/toy/toyLook';

const CSS = `
.test-tab { position: fixed; right: 74px; bottom: 10px; z-index: 50; padding: 3px 7px;
  font: 10px/1.2 ui-monospace, Menlo, monospace; letter-spacing: 0.08em; color: #e6e6dc;
  background: rgba(14, 16, 15, 0.6); border: 1px solid rgba(255, 255, 255, 0.15); cursor: pointer; }
.test-panel { position: fixed; top: 12px; right: 12px; z-index: 55; width: 236px; max-height: calc(100% - 60px);
  overflow-y: auto; color: #e6e6dc; font: 12px/1.35 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.92); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 4px; }
.test-panel[hidden] { display: none; }
.test-head { padding: 8px 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  display: flex; justify-content: space-between; align-items: baseline; }
.test-title { font-weight: 700; letter-spacing: 0.12em; color: #f2e6b8; }
.test-hint { opacity: 0.6; font-size: 11px; }
.test-body { padding: 2px 10px 10px; }
.test-group { margin: 10px 0 4px; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase;
  color: #f2e6b8; opacity: 0.85; }
.test-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.test-grid.three { grid-template-columns: 1fr 1fr 1fr; }
.test-panel button { font: inherit; font-size: 11.5px; padding: 5px 4px; cursor: pointer; color: #e6e6dc;
  background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.2); }
.test-panel button.on { background: #f2e6b8; color: #141414; border-color: #f2e6b8; }
.test-panel label { display: flex; gap: 8px; align-items: center; padding: 4px 0; cursor: pointer; }
.test-panel input[type=checkbox] { width: 15px; height: 15px; accent-color: #9fd98a; }
.test-note { font-size: 10.5px; opacity: 0.6; margin-top: 4px; min-height: 1.3em; }
.test-note.placing { opacity: 1; color: #f2c94c; }
`;

const LOOK_LABELS: Readonly<Record<Look, string>> = {
  game: 'Game',
  classic: 'Classic toy',
  modern: 'Modern toy',
};

/** Where a spawn button puts what it spawns. */
export type SpawnPlace = 'cursor' | 'gate';

/** What a press in the panel asks for; the app turns it into a sim debug action. */
export type TestPanelRequest =
  | { readonly kind: 'invincible'; readonly on: boolean }
  | { readonly kind: 'refill' }
  | { readonly kind: 'spawn'; readonly index: number; readonly place: SpawnPlace }
  | { readonly kind: 'killEnemies' }
  | { readonly kind: 'resetCover' }
  | { readonly kind: 'holdWaves'; readonly on: boolean }
  | { readonly kind: 'skipWave' };

export interface TestPanelOptions {
  /** The spawn buttons' labels, in order (`spawn`'s `index`). */
  readonly spawns: readonly string[];
  readonly invincible: boolean;
  /** Fog of war on at the start (`?fog=`). */
  readonly fog: boolean;
  /** A wave run: show hold and skip. */
  readonly waves: boolean;
  readonly onRequest: (request: TestPanelRequest) => void;
  /** Pages opened in a new tab (the playtest plan, the dev map). */
  readonly links: readonly PlaytestLink[];
  /** The look drawn now; picking another reloads the game in it. */
  readonly look: Look;
  readonly onLook: (look: Look) => void;
}

/**
 * The playtest panel (T or the TEST tab): invincible, refill, spawns at the
 * cursor or a gate, kill all, reset cover, and in a wave run hold and skip.
 * Unlike the dev panel it changes the run in place, through the sim's debug
 * actions; only the look reloads the game. Keys and clicks inside it never
 * reach the game.
 */
export class TestPanel {
  private readonly root = document.createElement('div');
  private readonly tab = document.createElement('button');
  private readonly style = document.createElement('style');
  private readonly note = document.createElement('div');
  private readonly invincibleBox = document.createElement('input');
  private readonly fogBox = document.createElement('input');
  private readonly holdBox = document.createElement('input');
  private readonly placeButtons = new Map<SpawnPlace, HTMLButtonElement>();
  private place: SpawnPlace = 'cursor';
  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.code === TEST_PANEL_KEY && !event.repeat) {
      this.toggle();
    }
  };

  constructor(
    parent: HTMLElement,
    private readonly options: TestPanelOptions,
  ) {
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.tab.className = 'test-tab';
    this.tab.textContent = 'TEST T';
    this.tab.addEventListener('click', () => this.toggle());
    this.root.className = 'test-panel';
    this.root.hidden = true;
    this.build();
    this.isolate(this.root);
    this.isolate(this.tab);
    parent.append(this.tab, this.root);
    window.addEventListener('keydown', this.onKey);
  }

  /** Whether your vehicles are to be invincible (kept across restarts). */
  get invincible(): boolean {
    return this.invincibleBox.checked;
  }

  /** Whether the fog of war is on: read each frame, since it is only in the picture. */
  get fog(): boolean {
    return this.fogBox.checked;
  }

  /** Whether the waves are held (kept across restarts). */
  get holding(): boolean {
    return this.holdBox.checked;
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
  }

  /** Shows that the next click on the ground places `label`, or clears it. */
  setPlacing(label: string | undefined): void {
    this.note.classList.toggle('placing', label !== undefined);
    this.note.textContent =
      label === undefined
        ? 'Spawns face you.'
        : `Click the ground to place: ${label}. Press its button again to cancel.`;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
    this.tab.remove();
    this.style.remove();
  }

  private build(): void {
    const head = document.createElement('div');
    head.className = 'test-head';
    head.innerHTML =
      '<span class="test-title">PLAYTEST</span><span class="test-hint">T to close</span>';
    const body = document.createElement('div');
    body.className = 'test-body';
    const request = this.options.onRequest;

    body.append(this.group('You'));
    this.invincibleBox.checked = this.options.invincible;
    body.append(
      this.check(this.invincibleBox, 'Invincible', (on) => request({ kind: 'invincible', on })),
    );
    body.append(this.grid([this.button('Refill armor', () => request({ kind: 'refill' }))]));

    this.fogBox.checked = this.options.fog;
    body.append(
      this.group('Sight'),
      this.check(this.fogBox, 'Fog of war (overhead)', () => undefined),
    );

    body.append(this.group('Spawn'));
    const places = (['cursor', 'gate'] as const).map((place) => {
      const button = this.button(place === 'cursor' ? 'At cursor' : 'At a gate', () =>
        this.choosePlace(place),
      );
      this.placeButtons.set(place, button);
      return button;
    });
    body.append(this.grid(places));
    this.choosePlace('cursor');
    const spawns = this.options.spawns.map((label, index) =>
      this.button(label, () => request({ kind: 'spawn', index, place: this.place })),
    );
    body.append(this.grid(spawns));
    this.setPlacing(undefined);
    body.append(this.note);

    body.append(this.group('Arena'));
    body.append(
      this.grid([
        this.button('Kill all enemies', () => request({ kind: 'killEnemies' })),
        this.button('Reset cover', () => request({ kind: 'resetCover' })),
      ]),
    );

    if (this.options.waves) {
      body.append(this.group('Waves'));
      body.append(
        this.check(this.holdBox, 'Hold waves', (on) => request({ kind: 'holdWaves', on })),
      );
      body.append(this.grid([this.button('Skip wave', () => request({ kind: 'skipWave' }))]));
    }

    body.append(this.group('Look (reloads)'));
    const looks = LOOKS.map((look) => {
      const button = this.button(LOOK_LABELS[look], () => {
        if (look !== this.options.look) {
          this.options.onLook(look);
        }
      });
      button.classList.toggle('on', look === this.options.look);
      return button;
    });
    body.append(this.grid(looks, 'three'));

    body.append(this.group('Pages (new tab)'));
    const links = this.options.links.map(({ label, url }) =>
      this.button(label, () => window.open(url, '_blank', 'noopener')),
    );
    body.append(this.grid(links));
    this.root.append(head, body);
  }

  private choosePlace(place: SpawnPlace): void {
    this.place = place;
    for (const [each, button] of this.placeButtons) {
      button.classList.toggle('on', each === place);
    }
  }

  private group(text: string): HTMLDivElement {
    const heading = document.createElement('div');
    heading.className = 'test-group';
    heading.textContent = text;
    return heading;
  }

  private grid(children: readonly HTMLElement[], columns?: 'three'): HTMLDivElement {
    const grid = document.createElement('div');
    grid.className = columns === undefined ? 'test-grid' : `test-grid ${columns}`;
    grid.append(...children);
    return grid;
  }

  private button(text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.textContent = text;
    button.addEventListener('click', () => {
      onClick();
      button.blur(); // Space would press it again
    });
    return button;
  }

  private check(
    box: HTMLInputElement,
    text: string,
    onChange: (on: boolean) => void,
  ): HTMLLabelElement {
    const label = document.createElement('label');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      onChange(box.checked);
      box.blur();
    });
    label.append(box, text);
    return label;
  }

  /** Key and pointer events inside the panel stay out of the game (as the dev panel's); T still closes it. */
  private isolate(element: HTMLElement): void {
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup'] as const) {
      element.addEventListener(type, (event) => {
        if (event instanceof KeyboardEvent && event.code === TEST_PANEL_KEY && type === 'keydown') {
          if (!event.repeat) {
            this.toggle();
          }
          event.preventDefault();
        }
        event.stopPropagation();
      });
    }
  }
}
