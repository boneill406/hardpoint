import { MenuNavigator } from './MenuNavigator';

/** Label–value rows in a box, with an optional heading above it. */
export interface MenuTable {
  readonly heading?: string;
  /** A row at the top of the box, set apart from the rest (the summary's "Played as", P73). */
  readonly lead?: MenuRow;
  readonly rows: readonly MenuRow[];
}

/** A label and its value. */
export type MenuRow = readonly [string, MenuValue];

/** A row's value: text, or pictures with or without text before them (the summary's vehicles, P47). */
export type MenuValue =
  | string
  | {
      readonly text?: string;
      readonly pictures: readonly MenuPicture[];
      /** On a block of their own under the row, each named under it (the summary's kills). */
      readonly labeled?: boolean;
    };

export interface MenuPicture {
  readonly src: string;
  /** Size in u: vehicles are drawn at one scale, so a heavy tank looks bigger than a scout (soldiers are enlarged). */
  readonly width: number;
  readonly height: number;
  /** What it shows, for the tooltip. */
  readonly name: string;
  /** Text after it: "(8x)". */
  readonly note: string;
}

/** How big the summary's pictures are drawn: px per u. */
const PICTURE_SCALE = 24;

/** An item whose value is changed in place, with left / right (a match option). */
export interface MenuChoice {
  readonly label: string;
  readonly value: string;
}

/** A button with a picture over its label: a map on the map browser (menus plan step 5). */
export interface MenuCard {
  readonly label: string;
  /** The picture's source (a data URL). */
  readonly picture: string;
  /** A short line under the label. */
  readonly note?: string;
  /** How the note reads: in use, yours but not in use, or more than you can pay. */
  readonly state?: 'equipped' | 'owned' | 'short';
}

/** Pages of one screen, across its top: Q / E, the pad's bumpers or a click turn them. */
export interface MenuTabs {
  readonly names: readonly string[];
  readonly selected: number;
}

/** What the highlighted item is, beside the list: a picture, a few words, and its numbers. */
export interface MenuDetails {
  readonly title: string;
  readonly text?: string;
  readonly picture?: string;
  readonly stats?: readonly MenuStat[];
  /** Short words on what sets it apart. */
  readonly traits?: readonly string[];
}

/** A number on a details panel; with `share` (0..1) a bar under it. */
export interface MenuStat {
  readonly label: string;
  readonly text: string;
  readonly share?: number;
}

/** What a screen shows: a heading, optional lines under it, and the choices. */
export interface MenuContent {
  readonly title: string;
  readonly tone?: 'info' | 'good' | 'bad';
  readonly lines?: readonly string[];
  /** The run summary's stats, shown under the title, above the lines. */
  readonly tables?: readonly MenuTable[];
  /** Buttons and choices, top to bottom. Empty for "press any key". */
  readonly items: readonly (string | MenuChoice | MenuCard)[];
  /** The item highlighted at first; the first one if not given. */
  readonly selected?: number;
  /** Lays the items out in columns this many long, top to bottom, then left to right (a long list). */
  readonly columnLength?: number;
  /** Lays the items out in rows this many wide (cards); every arrow key moves through the grid. */
  readonly columns?: number;
  /** A line under the items about the highlighted one, by index; none for the rest. */
  readonly hints?: readonly (string | undefined)[];
  readonly tabs?: MenuTabs;
  /** Beside the items: what each one is, by its place in the list (nothing for one with none). */
  readonly details?: readonly (MenuDetails | undefined)[];
  /** In a column down the left side, the game showing on the right (the main menu, over its battle). */
  readonly side?: boolean;
  /** A text field above the items (Join's room code): what it holds, its placeholder, and its length. */
  readonly field?: MenuField;
}

export interface MenuField {
  readonly value: string;
  readonly placeholder: string;
  readonly length: number;
}

/** Keys a menu's text field leaves to the menu: Enter chooses, Esc goes back, up and down move. */
const FIELD_PASSES = new Set(['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown']);

const CSS = `
.menu { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center;
  justify-content: center; justify-content: safe center; overflow-y: auto; gap: 14px; padding: 24px 16px; box-sizing: border-box; background: rgba(10, 11, 10, 0.62); color: #e6e6dc;
  font: 14px/1.3 ui-monospace, Menlo, monospace; letter-spacing: 0.08em; user-select: none; }
.menu[hidden] { display: none; }
.menu.side { align-items: flex-start; padding-left: max(5vw, 24px);
  background: linear-gradient(90deg, rgba(10, 11, 10, 0.9) 0, rgba(10, 11, 10, 0.72) 380px, rgba(10, 11, 10, 0) 760px); }
.menu.side .menu-line, .menu.side .menu-hint { max-width: 400px; }
.menu > * { flex-shrink: 0; }
.menu.side .menu-items { min-width: 260px; }
.menu-title { font: 700 48px/1 ui-monospace, Menlo, monospace; letter-spacing: 0.2em; color: #f2e6b8;
  text-shadow: 0 2px 0 #000; margin-bottom: 6px; }
.menu-title.good { color: #9fef7a; }
.menu-title.bad { color: #ff6a50; }
.menu-line { opacity: 0.85; text-transform: uppercase; white-space: pre-line; }
.menu-hint { min-height: 1.3em; opacity: 0.85; color: #f2e6b8; }
.menu-table { display: grid; grid-template-columns: auto auto; gap: 6px 28px; margin-top: 6px;
  padding: 12px 18px; background: rgba(0, 0, 0, 0.35); border: 1px solid rgba(255, 255, 255, 0.1); }
.menu-tables { display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-start;
  gap: 14px 24px; max-width: 100%; min-height: 0; flex: 0 1 auto; overflow-y: auto; }
.menu-block { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.menu-heading { text-transform: uppercase; color: #f2e6b8; margin-top: 4px; }
.menu-lead { margin-bottom: 18px; }
.menu-label { text-transform: uppercase; opacity: 0.75; align-self: center; }
.menu-value { text-align: right; color: #f2e6b8; }
.menu-pictures { display: flex; flex-wrap: wrap; gap: 6px 16px; justify-content: flex-end;
  align-items: center; max-width: 420px; }
.menu-picture { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
.menu-picture img { display: block; }
.menu-gallery { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: center;
  align-items: flex-end; gap: 14px 26px; padding: 8px 0 6px; max-width: 720px; justify-self: center; }
.menu-gallery .menu-picture { flex-direction: column; gap: 4px; }
.menu-caption { color: #f2e6b8; text-align: center; line-height: 1.25; }
.menu-caption small { display: block; opacity: 0.7; font-size: 12px; letter-spacing: 0.05em; }
.menu-items { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; min-width: 200px; }
.menu-item { font: inherit; letter-spacing: inherit; text-transform: uppercase; color: inherit;
  background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 8px 16px; cursor: pointer; }
.menu-choice { display: grid; grid-template-columns: 110px 24px 200px 24px; align-items: center; text-align: left; }
.menu-choice > :not(:first-child) { text-align: center; }
.menu-item.selected { background: #f2e6b8; color: #141414; border-color: #f2e6b8; }
.menu-card { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px; }
.menu-card img { display: block; image-rendering: pixelated; }
.menu-card small { opacity: 0.7; font-size: 11px; letter-spacing: 0.05em; text-transform: none; }
.menu.side .menu-choice { grid-template-columns: 130px 24px 180px 24px; padding: 5px 14px; }
.menu-card .menu-note { font-size: 13px; opacity: 1; }
.menu-card .menu-note.equipped, .menu-card .menu-note.owned { font-size: 11px; letter-spacing: 0.06em;
  text-transform: uppercase; padding: 1px 6px; border: 1px solid #9fef7a; border-radius: 3px; }
.menu-card .menu-note.equipped, .menu-card.selected .menu-note.equipped { background: #9fef7a; color: #141414; font-weight: 700; }
.menu-card .menu-note.owned { color: #cfd6c4; border-color: rgba(207, 214, 196, 0.45); }
.menu-star { display: inline-block; width: 1.55em; height: 1.55em; vertical-align: -0.4em; margin: 0 -0.25em; }
.menu-star path { fill: #ffc933; stroke: #000; stroke-width: 2; stroke-linejoin: round; }
.menu-card .menu-note.short { color: #ff9a80; opacity: 0.8; }
.menu-card.selected .menu-note { color: #141414; opacity: 1; }
.menu-tabs { display: flex; gap: 4px; }
.menu-tab { font: inherit; letter-spacing: inherit; text-transform: uppercase; color: inherit; cursor: pointer;
  background: none; border: 0; border-bottom: 2px solid rgba(255, 255, 255, 0.16); padding: 6px 16px; opacity: 0.7; }
.menu-tab.selected { color: #f2e6b8; border-color: #f2e6b8; opacity: 1; }
.menu-body { display: flex; gap: 20px; align-items: flex-start; justify-content: center; }
.menu-body .menu-item:not(.selected) { background: rgba(24, 26, 23, 0.82); }
.menu-body .menu-card { width: 142px; box-sizing: border-box; font-size: 12px; letter-spacing: 0.03em; justify-content: space-between; }
.menu-body .menu-card.selected { background: #3a3d31; color: #f2e6b8; box-shadow: 0 0 0 2px #f2e6b8; }
.menu-body .menu-card.selected .menu-note:not(.equipped) { color: #f2e6b8; }
.menu-body .menu-items > :not(.menu-card) { align-self: start; }
.menu-body .menu-card img { width: 124px; height: 72px; object-fit: contain; image-rendering: auto; }
.menu-details { width: 300px; min-height: 380px; box-sizing: border-box; margin-top: 10px; padding: 16px 18px;
  background: rgba(24, 26, 23, 0.82); border: 1px solid rgba(255, 255, 255, 0.16); letter-spacing: 0.03em; }
.menu-details img { display: block; width: 100%; height: 150px; object-fit: contain; margin-bottom: 10px; }
.menu-details h3 { margin: 0 0 6px; font: 700 18px/1.2 ui-monospace, Menlo, monospace; color: #f2e6b8; }
.menu-details p { margin: 0 0 12px; opacity: 0.85; }
.menu-stat { display: flex; justify-content: space-between; margin-top: 7px; }
.menu-stat span:first-child { opacity: 0.7; }
.menu-stat span:last-child { color: #f2e6b8; }
.menu-bar { height: 5px; margin-top: 3px; background: rgba(255, 255, 255, 0.1); }
.menu-bar div { height: 100%; background: #c9b56a; }
.menu-traits { margin-top: 14px; font-size: 12px; opacity: 0.85; }
.menu-field { font: 700 28px/1 ui-monospace, Menlo, monospace; letter-spacing: 0.4em; text-align: center;
  text-transform: uppercase; width: 9em; padding: 10px 0 10px 0.4em; color: #f2e6b8; background: rgba(0, 0, 0, 0.45);
  border: 1px solid rgba(242, 230, 184, 0.5); outline: none; user-select: text; }
.menu-field::placeholder { color: rgba(242, 230, 184, 0.25); }
`;

/**
 * A full-screen menu over the game (M5-4, plan D8): title, pause and summary
 * all use it. Mouse hover and click work directly; keyboard and pad go through
 * `move` and `confirm`, called by the app from `MenuInput`.
 */
export class MenuScreen {
  private readonly root: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly navigator = new MenuNavigator(0);
  private buttons: HTMLButtonElement[] = [];
  /** Which items are choices rather than buttons. */
  private choices: boolean[] = [];
  private hints: readonly (string | undefined)[] = [];
  private columns: number | undefined;
  private hint: HTMLDivElement | undefined;
  private tabs: MenuTabs | undefined;
  private details: readonly (MenuDetails | undefined)[] = [];
  private panel: HTMLDivElement | undefined;

  constructor(
    parent: HTMLElement,
    private readonly onChoose: (index: number) => void,
    /** A choice was stepped: 1 = next value, −1 = the one before. */
    private readonly onStep: (index: number, step: 1 | -1) => void = () => undefined,
    /** The text field was typed in: what it holds; returns what it should show (tidied). */
    private readonly onField: (text: string) => string = (text) => text,
    /** Another tab was asked for. */
    private readonly onTab: (index: number) => void = () => undefined,
  ) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root = document.createElement('div');
    this.root.className = 'menu';
    this.root.hidden = true;
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(content: MenuContent): void {
    this.root.replaceChildren();
    this.root.classList.toggle('side', content.side === true);
    const title = document.createElement('div');
    title.className = `menu-title ${content.tone ?? 'info'}`;
    title.textContent = content.title;
    this.root.append(title);
    this.tabs = content.tabs;
    if (content.tabs !== undefined) {
      this.root.append(this.tabRow(content.tabs));
    }
    // Side by side, wrapping, and only they scroll: the title and buttons always fit.
    const tables = document.createElement('div');
    tables.className = 'menu-tables';
    for (const { heading, lead, rows } of content.tables ?? []) {
      const block = document.createElement('div');
      block.className = 'menu-block';
      if (heading !== undefined) {
        const name = document.createElement('div');
        name.className = 'menu-heading';
        name.textContent = heading;
        block.append(name);
      }
      const table = document.createElement('div');
      table.className = 'menu-table';
      for (const row of lead === undefined ? rows : [lead, ...rows]) {
        const [label, value] = row;
        const name = document.createElement('div');
        name.className = 'menu-label';
        name.textContent = label;
        const amount = document.createElement('div');
        amount.className = 'menu-value';
        const gallery = typeof value !== 'string' && value.labeled === true;
        if (gallery) {
          write(amount, value.text ?? '');
        } else {
          fillValue(amount, value);
        }
        for (const cell of row === lead ? [name, amount] : []) {
          cell.classList.add('menu-lead');
        }
        table.append(name, amount);
        if (gallery) {
          table.append(galleryOf(value.pictures));
        }
      }
      block.append(table);
      tables.append(block);
    }
    if (tables.childElementCount > 0) {
      this.root.append(tables);
    }
    for (const text of content.lines ?? []) {
      const line = document.createElement('div');
      line.className = 'menu-line';
      write(line, text);
      this.root.append(line);
    }
    const field = content.field === undefined ? undefined : this.textField(content.field);
    const list = document.createElement('div');
    list.className = 'menu-items';
    this.columns = content.columns;
    if (content.columns !== undefined) {
      Object.assign(list.style, {
        display: 'grid',
        gridTemplateColumns: `repeat(${content.columns}, auto)`,
        gap: '10px',
      });
    } else if (content.columnLength !== undefined) {
      Object.assign(list.style, {
        display: 'grid',
        gridTemplateRows: `repeat(${content.columnLength}, auto)`,
        gridAutoFlow: 'column',
        columnGap: '12px',
      });
    }
    this.choices = content.items.map((item) => typeof item !== 'string' && 'value' in item);
    this.buttons = content.items.map((item, index) => {
      const button =
        typeof item === 'string'
          ? this.plainButton(item, index)
          : 'value' in item
            ? this.choiceButton(item, index)
            : this.cardButton(item, index);
      button.addEventListener('pointerenter', () => this.highlight(index));
      list.append(button);
      return button;
    });
    this.details = content.details ?? [];
    this.panel = undefined;
    if (content.details !== undefined) {
      const body = document.createElement('div');
      body.className = 'menu-body';
      this.panel = document.createElement('div');
      this.panel.className = 'menu-details';
      body.append(list, this.panel);
      this.root.append(body);
    } else if (this.buttons.length > 0) {
      this.root.append(list);
    }
    this.hints = content.hints ?? [];
    this.hint = undefined;
    if (content.hints !== undefined) {
      this.hint = document.createElement('div');
      this.hint.className = 'menu-hint';
      this.root.append(this.hint);
    }
    this.navigator.reset(this.buttons.length, content.selected);
    this.highlight(this.navigator.index);
    this.root.hidden = false;
    field?.focus();
  }

  /**
   * A text field, placed before the items. Its keys are its own: they never
   * reach the game or the menu's own keys (W and S move the menu), but for
   * Enter, Esc and up / down, which work the menu as anywhere else.
   */
  private textField(spec: MenuField): HTMLInputElement {
    const input = document.createElement('input');
    input.className = 'menu-field';
    input.value = spec.value;
    input.placeholder = spec.placeholder;
    input.maxLength = spec.length * 8; // room for a pasted link, tidied to the code
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.addEventListener('input', () => {
      input.value = this.onField(input.value);
    });
    for (const type of ['keydown', 'keyup'] as const) {
      input.addEventListener(type, (event) => {
        if (!FIELD_PASSES.has(event.code)) {
          event.stopPropagation();
        }
      });
    }
    this.root.append(input);
    return input;
  }

  /** The item highlighted now, to keep it when the same screen is shown again (the lobby's changes). */
  get selectedIndex(): number {
    return this.navigator.index;
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Up / down (arrow keys, D-pad or stick): in a grid, a row at a time, past either end to the last item and on round. */
  move(delta: number): void {
    const last = this.buttons.length - 1;
    const index = this.navigator.index;
    if (this.columns !== undefined) {
      const target = index + delta * this.columns;
      const wrapped = index === last && delta > 0 ? 0 : last;
      this.highlight(target >= 0 && target <= last ? target : wrapped);
      return;
    }
    this.navigator.move(delta);
    this.highlight(this.navigator.index);
  }

  /** Left / right: change the highlighted choice; in a grid, the next or previous item. Else nothing. */
  step(step: 1 | -1): void {
    if (this.choices[this.navigator.index] === true) {
      this.onStep(this.navigator.index, step);
    } else if (this.columns !== undefined) {
      this.navigator.move(step);
      this.highlight(this.navigator.index);
    }
  }

  /** Q / E or the pad's bumpers: the tab before or after, round. */
  turnTab(step: 1 | -1): void {
    if (this.tabs !== undefined) {
      const { names, selected } = this.tabs;
      this.onTab((selected + step + names.length) % names.length);
    }
  }

  /** Enter / Space / A: choose the highlighted button, or step the highlighted choice. */
  confirm(): void {
    if (this.choices[this.navigator.index] === true) {
      this.step(1);
    } else if (this.buttons.length > 0) {
      this.onChoose(this.navigator.index);
    }
  }

  dispose(): void {
    this.root.remove();
    this.style.remove();
  }

  private tabRow({ names, selected }: MenuTabs): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'menu-tabs';
    names.forEach((name, index) => {
      const tab = document.createElement('button');
      tab.className = `menu-tab${index === selected ? ' selected' : ''}`;
      tab.textContent = name;
      tab.addEventListener('click', () => this.onTab(index));
      row.append(tab);
    });
    return row;
  }

  private cardButton(card: MenuCard, index: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'menu-item menu-card';
    const image = document.createElement('img');
    image.src = card.picture;
    image.alt = card.label;
    const label = document.createElement('span');
    label.textContent = card.label;
    button.append(image, label);
    if (card.note !== undefined) {
      const note = document.createElement('small');
      note.className = `menu-note ${card.state ?? ''}`;
      write(note, card.note);
      button.append(note);
    }
    button.addEventListener('click', () => this.onChoose(index));
    return button;
  }

  private plainButton(label: string, index: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'menu-item';
    write(button, label);
    button.addEventListener('click', () => this.onChoose(index));
    return button;
  }

  /** `label ◀ value ▶`: a click on ◀ steps back, anywhere else on. */
  private choiceButton(choice: MenuChoice, index: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'menu-item menu-choice';
    const [label, back, value, next] = [choice.label, '◀', choice.value, '▶'].map((text) => {
      const part = document.createElement('span');
      part.textContent = text;
      return part;
    }) as [HTMLSpanElement, HTMLSpanElement, HTMLSpanElement, HTMLSpanElement];
    button.append(label, back, value, next);
    button.addEventListener('click', (event) => this.onStep(index, event.target === back ? -1 : 1));
    return button;
  }

  private highlight(index: number): void {
    this.navigator.set(index);
    this.buttons.forEach((button, i) => {
      button.classList.toggle('selected', i === this.navigator.index);
    });
    if (this.hint !== undefined) {
      this.hint.textContent = this.hints[this.navigator.index] ?? '';
    }
    this.buttons[this.navigator.index]?.scrollIntoView({ block: 'nearest' });
    if (this.panel !== undefined) {
      const details = this.details[this.navigator.index];
      this.panel.style.visibility = details === undefined ? 'hidden' : 'visible';
      if (details !== undefined) {
        fillDetails(this.panel, details);
      }
    }
  }
}

function fillDetails(panel: HTMLElement, details: MenuDetails): void {
  panel.replaceChildren();
  const add = (tag: string, className: string, text = '', parent = panel): HTMLElement => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  if (details.picture !== undefined) {
    const image = document.createElement('img');
    image.src = details.picture;
    image.alt = details.title;
    panel.append(image);
  }
  add('h3', '', details.title);
  if (details.text !== undefined) {
    add('p', '', details.text);
  }
  for (const { label, text, share } of details.stats ?? []) {
    const row = add('div', 'menu-stat');
    add('span', '', label, row);
    add('span', '', text, row);
    if (share !== undefined) {
      const bar = add('div', 'menu-bar');
      add('div', '', '', bar).style.width = `${Math.round(100 * Math.min(1, share))}%`;
    }
  }
  if (details.traits !== undefined && details.traits.length > 0) {
    add('div', 'menu-traits', details.traits.join(' · '));
  }
}

const SVG = 'http://www.w3.org/2000/svg';
const STAR = 'M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z';

/** Puts text in an element, each ★ in it drawn as a gold star, bigger than the letters. */
function write(element: HTMLElement, text: string): void {
  element.replaceChildren();
  text.split('★').forEach((part, index) => {
    if (index > 0) {
      const star = document.createElementNS(SVG, 'svg');
      star.setAttribute('class', 'menu-star');
      star.setAttribute('viewBox', '0 0 24 24');
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', 'stars');
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', STAR);
      star.append(path);
      element.append(star);
    }
    element.append(part);
  });
}

function fillValue(cell: HTMLElement, value: MenuValue): void {
  if (typeof value === 'string') {
    write(cell, value);
    return;
  }
  cell.classList.add('menu-pictures');
  if (value.text !== undefined) {
    cell.append(textSpan(value.text));
  }
  for (const shown of value.pictures) {
    const image = imageOf(shown);
    const picture = document.createElement('span');
    picture.className = 'menu-picture';
    picture.append(image, textSpan(shown.note));
    cell.append(picture);
  }
}

function textSpan(text: string): HTMLSpanElement {
  const span = document.createElement('span');
  write(span, text);
  return span;
}

/** Pictures in a block of their own, each with its name and note under it. */
function galleryOf(pictures: readonly MenuPicture[]): HTMLDivElement {
  const gallery = document.createElement('div');
  gallery.className = 'menu-gallery';
  for (const picture of pictures) {
    const cell = document.createElement('span');
    cell.className = 'menu-picture';
    const caption = document.createElement('span');
    caption.className = 'menu-caption';
    caption.append(
      picture.name,
      Object.assign(document.createElement('small'), { textContent: picture.note }),
    );
    cell.append(imageOf(picture), caption);
    gallery.append(cell);
  }
  return gallery;
}

function imageOf({ src, width, height, name }: MenuPicture): HTMLImageElement {
  const image = document.createElement('img');
  image.src = src;
  image.alt = image.title = name;
  image.width = Math.round(width * PICTURE_SCALE);
  image.height = Math.round(height * PICTURE_SCALE);
  return image;
}
