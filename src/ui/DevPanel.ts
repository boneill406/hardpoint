import type { DebugParamGroup, DebugParamSpec } from '../app/debugParams';
import { DEV_PANEL_KEY } from '../input/bindings';

const CSS = `
.dev-tab { position: fixed; right: 10px; bottom: 10px; z-index: 50; padding: 3px 7px;
  font: 10px/1.2 ui-monospace, Menlo, monospace; letter-spacing: 0.08em; color: #e6e6dc;
  background: rgba(14, 16, 15, 0.6); border: 1px solid rgba(255, 255, 255, 0.15); cursor: pointer; }
.dev-panel { position: fixed; top: 12px; right: 12px; bottom: 12px; z-index: 60; width: 320px;
  display: flex; flex-direction: column; color: #e6e6dc; font: 12px/1.35 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.94); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 4px; }
.dev-panel[hidden] { display: none; }
.dev-head { padding: 10px 12px; border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  display: flex; justify-content: space-between; align-items: baseline; }
.dev-title { font-weight: 700; letter-spacing: 0.12em; color: #f2e6b8; }
.dev-hint { opacity: 0.6; font-size: 11px; }
.dev-body { overflow-y: auto; padding: 4px 12px 10px; flex: 1; }
.dev-group { margin: 12px 0 4px; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase;
  color: #f2e6b8; opacity: 0.85; }
.dev-row { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 5px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05); align-items: center; }
.dev-row.changed .dev-label::after { content: ' •'; color: #f2c94c; }
.dev-help { grid-column: 1 / 3; font-size: 10.5px; opacity: 0.55; }
.dev-row select, .dev-row input[type=text] { font: inherit; color: #e6e6dc; background: #22241f;
  border: 1px solid rgba(255, 255, 255, 0.2); padding: 2px 4px; max-width: 130px; }
.dev-row input[type=checkbox] { width: 16px; height: 16px; accent-color: #9fd98a; }
.dev-foot { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
.dev-foot button { flex: 1; font: inherit; letter-spacing: 0.06em; padding: 7px 8px; cursor: pointer;
  color: #e6e6dc; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.2); }
.dev-foot button.primary { background: #f2e6b8; color: #141414; border-color: #f2e6b8; }
`;

const GROUPS: readonly DebugParamGroup[] = ['Game', 'Feel', 'Debug views', 'Camera and controls'];
/** The key that opens and closes the panel (`DEV_PANEL_KEY`, the one left of 1). */
const TOGGLE_KEY = DEV_PANEL_KEY;

/**
 * The dev panel: every URL option in one place, so nobody has to remember the
 * query strings. Built from `DEBUG_PARAM_SPECS`; changes collect until "Apply
 * & reload", which writes them to the URL (most options are read once at
 * startup). Open and close with ` or the DEV tab. Keys and clicks inside it
 * never reach the game.
 */
export class DevPanel {
  private readonly root: HTMLDivElement;
  private readonly tab: HTMLButtonElement;
  private readonly style: HTMLStyleElement;
  private readonly values: Record<string, string>;

  constructor(
    parent: HTMLElement,
    private readonly specs: readonly DebugParamSpec[],
    private readonly initial: Readonly<Record<string, string>>,
    private readonly onApply: (values: Readonly<Record<string, string>>) => void,
  ) {
    this.values = { ...initial };
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);

    this.tab = document.createElement('button');
    this.tab.className = 'dev-tab';
    this.tab.textContent = 'DEV `';
    this.tab.addEventListener('click', () => this.toggle());

    this.root = document.createElement('div');
    this.root.className = 'dev-panel';
    this.root.hidden = true;
    this.build();
    this.isolate(this.root);
    this.isolate(this.tab);
    parent.append(this.tab, this.root);

    window.addEventListener('keydown', (event) => {
      if (event.code === TOGGLE_KEY && !event.repeat) {
        this.toggle();
      }
    });
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
  }

  dispose(): void {
    this.root.remove();
    this.tab.remove();
    this.style.remove();
  }

  private build(): void {
    const head = document.createElement('div');
    head.className = 'dev-head';
    head.innerHTML =
      '<span class="dev-title">DEV PANEL</span><span class="dev-hint">` to close</span>';

    const body = document.createElement('div');
    body.className = 'dev-body';
    for (const group of GROUPS) {
      const heading = document.createElement('div');
      heading.className = 'dev-group';
      heading.textContent = group;
      body.append(heading);
      for (const spec of this.specs.filter((candidate) => candidate.group === group)) {
        body.append(this.row(spec));
      }
    }

    const foot = document.createElement('div');
    foot.className = 'dev-foot';
    const apply = this.button('Apply & reload', () => this.onApply(this.values), true);
    const reset = this.button('Reset all', () => {
      const defaults = Object.fromEntries(this.specs.map((spec) => [spec.name, spec.default]));
      this.onApply(defaults);
    });
    foot.append(apply, reset);

    this.root.append(head, body, foot);
  }

  private row(spec: DebugParamSpec): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'dev-row';
    const label = document.createElement('span');
    label.className = 'dev-label';
    label.textContent = spec.label;
    const help = document.createElement('span');
    help.className = 'dev-help';
    help.textContent = `?${spec.name} · ${spec.help}`;
    const markChanged = (): void => {
      row.classList.toggle('changed', this.values[spec.name] !== this.initial[spec.name]);
    };
    row.append(label, this.control(spec, markChanged), help);
    return row;
  }

  private control(spec: DebugParamSpec, onChange: () => void): HTMLElement {
    const current = this.values[spec.name] ?? spec.default;
    const set = (value: string): void => {
      this.values[spec.name] = value;
      onChange();
    };
    switch (spec.kind) {
      case 'toggle': {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = current === 'on';
        box.addEventListener('change', () => set(box.checked ? 'on' : 'off'));
        return box;
      }
      case 'choice': {
        const select = document.createElement('select');
        for (const option of spec.options) {
          const item = document.createElement('option');
          item.value = option;
          item.textContent = spec.optionLabels?.[option] ?? (option === '' ? '(default)' : option);
          item.selected = option === current;
          select.append(item);
        }
        select.addEventListener('change', () => set(select.value));
        return select;
      }
      case 'text': {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = current;
        input.placeholder = spec.placeholder;
        input.addEventListener('input', () => set(input.value));
        return input;
      }
    }
  }

  private button(text: string, onClick: () => void, primary = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.textContent = text;
    if (primary) {
      button.className = 'primary';
    }
    button.addEventListener('click', onClick);
    return button;
  }

  /**
   * Stops key and pointer events inside the panel from reaching the game's
   * window listeners (arrow keys in a dropdown would otherwise drive the tank,
   * and a click on the title would start the run). The toggle key still works.
   */
  private isolate(element: HTMLElement): void {
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup'] as const) {
      element.addEventListener(type, (event) => {
        if (event instanceof KeyboardEvent && event.code === TOGGLE_KEY && type === 'keydown') {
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
