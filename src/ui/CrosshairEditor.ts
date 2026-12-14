import {
  CENTER_MARKS,
  DEFAULT_CROSSHAIR,
  NUMBER_SPECS,
  RETICLE_PRESETS,
  RETICLE_SHAPES,
  clampStyle,
  numberOf,
  presetOf,
  serializeStyle,
  withNumber,
  withPreset,
  type CrosshairStyle,
  type NumberSpec,
} from './crosshairStyle';

const CSS = `
.crosshair-editor { margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.15); }
.crosshair-editor summary { cursor: pointer; font-weight: 700; letter-spacing: 0.12em; color: #f2e6b8; }
.crosshair-editor summary:focus { outline: none; }
.crosshair-editor-group { margin: 8px 0 2px; font-size: 10.5px; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.08em; }
.crosshair-editor label.crosshair-editor-row { display: grid; grid-template-columns: 92px 1fr 34px; align-items: center; gap: 6px; padding: 1px 0; }
.crosshair-editor input[type=range] { width: 100%; margin: 0; accent-color: #e8d9a0; }
.crosshair-editor input[type=range]:disabled { opacity: 0.35; }
.crosshair-editor-value { text-align: right; opacity: 0.75; font-size: 11px; }
.crosshair-editor label.crosshair-editor-check { display: flex; gap: 6px; align-items: center; padding: 2px 0; }
.crosshair-editor-buttons { display: flex; gap: 6px; margin-top: 8px; }
.crosshair-editor button { flex: 1; font: inherit; color: #e6e6dc; background: #22241f; cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.2); padding: 3px 4px; }
.crosshair-editor button:hover { background: #2e3029; }
`;

const GROUP_LABELS: Record<NumberSpec['group'], string> = {
  reticle: 'Reticle (inner circle)',
  gauges: 'Indicators (outer circle)',
  marks: 'Marks',
};
const CUSTOM = 'custom';

/** One slider and the readout beside it. */
interface SliderRow {
  readonly spec: NumberSpec;
  readonly input: HTMLInputElement;
  readonly value: HTMLSpanElement;
}

/**
 * Your own default look (P12, Brendan): "Set as default" saves the current
 * look as it; "Reset to default" goes back to it (the built-in look if none).
 */
export interface EditorDefaults {
  readonly saved: CrosshairStyle | undefined;
  readonly onSet: (look: CrosshairStyle) => void;
}

/** Whether the fold-out starts open, and who to tell when it opens or closes (the app remembers it). */
export interface EditorFold {
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
}

/**
 * The crosshair's look, edited live (P8, P9, Brendan): a fold-out section of
 * the weapon picker (L, `?arsenal=on`). A reticle preset, or its shape and
 * center mark chosen apart; a slider per size (`NUMBER_SPECS`, off where the
 * choice doesn't use it); the barrel marker (the center mark follows the
 * barrel and snaps back, or none, P10), slashes and even spacing (which
 * solves the gap). Every change is reported at once; the app redraws the
 * crosshair and saves it. "Set as default" keeps the current look as yours
 * for "Reset to default"; "Built-in look" goes back to `DEFAULT_CROSSHAIR`.
 * "Copy" puts the settings (JSON) on the clipboard, to
 * paste into a chat or `DEFAULT_CROSSHAIR`.
 */
export class CrosshairEditor {
  readonly element: HTMLDetailsElement;
  private readonly style: HTMLStyleElement;
  private readonly sliders: SliderRow[] = [];
  private readonly preset: HTMLSelectElement;
  private readonly shape: HTMLSelectElement;
  private readonly center: HTMLSelectElement;
  private readonly barrel: HTMLSelectElement;
  private readonly slashes: HTMLInputElement;
  private readonly even: HTMLInputElement;
  private userDefault: CrosshairStyle | undefined;

  constructor(
    private look: CrosshairStyle,
    private readonly onChange: (look: CrosshairStyle) => void,
    fold: EditorFold,
    private readonly defaults: EditorDefaults,
  ) {
    this.userDefault = defaults.saved;
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.element = document.createElement('details');
    this.element.className = 'crosshair-editor';
    this.element.open = fold.open;
    this.element.addEventListener('toggle', () => fold.onToggle(this.element.open));
    const summary = document.createElement('summary');
    summary.textContent = 'CROSSHAIR';
    this.element.append(summary);

    this.preset = select(
      [
        ...RETICLE_PRESETS.map((preset) => ({ id: preset.name, label: preset.name })),
        { id: CUSTOM, label: 'Custom' },
      ],
      () => {
        const chosen = RETICLE_PRESETS.find((preset) => preset.name === this.preset.value);
        if (chosen !== undefined) {
          this.change(withPreset(this.look, chosen));
        }
      },
    );
    this.shape = select(RETICLE_SHAPES, () => {
      const shape = RETICLE_SHAPES.find((option) => option.id === this.shape.value)?.id;
      if (shape !== undefined) {
        this.change(clampStyle({ ...this.look, reticle: { ...this.look.reticle, shape } }));
      }
    });
    this.center = select(CENTER_MARKS, () => {
      const center = CENTER_MARKS.find((option) => option.id === this.center.value)?.id;
      if (center !== undefined) {
        this.change(clampStyle({ ...this.look, reticle: { ...this.look.reticle, center } }));
      }
    });
    this.barrel = select(
      [
        { id: 'follow', label: 'Center follows barrel' },
        { id: 'none', label: 'None' },
      ],
      () => {
        const barrel = this.barrel.value === 'none' ? 'none' : 'follow';
        this.change({ ...this.look, marks: { ...this.look.marks, barrel } });
      },
    );
    this.slashes = checkbox(() => {
      this.change({ ...this.look, marks: { ...this.look.marks, slashes: this.slashes.checked } });
    });
    this.even = checkbox(() => {
      this.change({
        ...this.look,
        gauges: { ...this.look.gauges, evenSpacing: this.even.checked },
      });
    });

    for (const group of ['reticle', 'gauges', 'marks'] as const) {
      this.element.append(groupHeading(GROUP_LABELS[group]));
      if (group === 'reticle') {
        this.element.append(
          selectRow('Preset', this.preset),
          selectRow('Shape', this.shape),
          selectRow('Center', this.center),
        );
      }
      for (const spec of NUMBER_SPECS.filter((candidate) => candidate.group === group)) {
        this.element.append(this.slider(spec));
      }
      if (group === 'gauges') {
        this.element.append(checkRow('Even spacing (solves the gap)', this.even));
      }
      if (group === 'marks') {
        this.element.append(selectRow('Barrel', this.barrel), checkRow('Slashes', this.slashes));
      }
    }
    this.element.append(this.buttons());
    this.refresh();
  }

  dispose(): void {
    this.element.remove();
    this.style.remove();
  }

  private change(look: CrosshairStyle): void {
    this.look = look;
    this.refresh();
    this.onChange(look);
  }

  /** Puts every control at the current look. */
  private refresh(): void {
    const { reticle, gauges, marks } = this.look;
    for (const row of this.sliders) {
      const value = numberOf(this.look, row.spec);
      row.input.value = String(value);
      row.value.textContent = formatValue(value);
      row.input.disabled = !this.inUse(row.spec);
    }
    this.preset.value = presetOf(this.look)?.name ?? CUSTOM;
    this.shape.value = reticle.shape;
    this.center.value = reticle.center;
    this.barrel.value = marks.barrel;
    this.slashes.checked = marks.slashes;
    this.even.checked = gauges.evenSpacing;
  }

  /** Whether a slider does anything with the current choices (it is grayed out if not). */
  private inUse(spec: NumberSpec): boolean {
    const { reticle, gauges, marks } = this.look;
    switch (spec.key) {
      case 'length':
        return spec.group === 'reticle' && !['none', 'ring'].includes(reticle.shape);
      case 'centerSize':
      case 'separation':
        return reticle.center !== 'none';
      case 'gap':
        return !gauges.evenSpacing;
      case 'slashLength':
        return marks.slashes;
      case 'snap':
        return marks.barrel === 'follow';
      default:
        return spec.key !== 'thickness' || spec.group !== 'reticle' || reticle.shape !== 'none';
    }
  }

  private slider(spec: NumberSpec): HTMLLabelElement {
    const row = document.createElement('label');
    row.className = 'crosshair-editor-row';
    const name = document.createElement('span');
    name.textContent = spec.label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    const value = document.createElement('span');
    value.className = 'crosshair-editor-value';
    input.addEventListener('input', () => {
      this.change(withNumber(this.look, spec, Number(input.value)));
    });
    input.addEventListener('change', () => input.blur());
    row.append(name, input, value);
    this.sliders.push({ spec, input, value });
    return row;
  }

  private buttons(): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'crosshair-editor-buttons';
    const save = button('Set as default', () => {
      this.userDefault = this.look;
      this.defaults.onSet(this.look);
      flash(save, 'Saved');
    });
    const reset = button('Reset to default', () => {
      this.change(this.userDefault ?? DEFAULT_CROSSHAIR);
    });
    const builtIn = button('Built-in look', () => {
      this.change(DEFAULT_CROSSHAIR);
    });
    const copy = button('Copy settings', () => {
      void navigator.clipboard.writeText(serializeStyle(this.look)).then(
        () => flash(copy, 'Copied'),
        () => flash(copy, 'Copy failed'),
      );
    });
    const second = document.createElement('div');
    second.className = 'crosshair-editor-buttons';
    row.append(save, reset);
    second.append(builtIn, copy);
    const both = document.createElement('div');
    both.append(row, second);
    return both;
  }
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.addEventListener('click', () => {
    onClick();
    element.blur();
  });
  return element;
}

function groupHeading(text: string): HTMLDivElement {
  const heading = document.createElement('div');
  heading.className = 'crosshair-editor-group';
  heading.textContent = text;
  return heading;
}

function select(
  options: readonly { readonly id: string; readonly label: string }[],
  onChange: () => void,
): HTMLSelectElement {
  const element = document.createElement('select');
  for (const { id, label } of options) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    element.append(option);
  }
  element.addEventListener('change', () => {
    onChange();
    element.blur();
  });
  return element;
}

function checkbox(onChange: () => void): HTMLInputElement {
  const element = document.createElement('input');
  element.type = 'checkbox';
  element.addEventListener('change', () => {
    onChange();
    element.blur();
  });
  return element;
}

function selectRow(text: string, control: HTMLSelectElement): HTMLLabelElement {
  const row = document.createElement('label');
  const name = document.createElement('span');
  name.textContent = text;
  row.append(name, control);
  return row;
}

function checkRow(text: string, control: HTMLInputElement): HTMLLabelElement {
  const row = document.createElement('label');
  row.className = 'crosshair-editor-check';
  const name = document.createElement('span');
  name.textContent = text;
  row.append(control, name);
  return row;
}

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function flash(button: HTMLButtonElement, text: string): void {
  const before = button.textContent;
  button.textContent = text;
  window.setTimeout(() => {
    button.textContent = before;
  }, 1200);
}
