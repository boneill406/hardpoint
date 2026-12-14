import {
  DEFAULT_CROSSHAIR,
  NUMBER_SPECS,
  numberOf,
  serializeStyle,
  withNumber,
  type CrosshairStyle,
  type NumberSpec,
} from './crosshairStyle';

const CSS = `
.crosshair-editor { margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.15); }
.crosshair-editor-title { font-weight: 700; letter-spacing: 0.12em; color: #f2e6b8; margin-bottom: 4px; }
.crosshair-editor-group { margin: 6px 0 2px; font-size: 10.5px; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.08em; }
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
  ring: 'Ring',
  gauges: 'Gauges',
  marks: 'Marks',
};

/** One slider and the readout beside it. */
interface SliderRow {
  readonly spec: NumberSpec;
  readonly input: HTMLInputElement;
  readonly value: HTMLSpanElement;
}

/**
 * The crosshair's look, edited live (P8, Brendan): a section of the weapon
 * picker (L, `?arsenal=on`) with a slider per size (`NUMBER_SPECS`), the
 * center and barrel marks, slashes on or off, and even spacing (which solves
 * the gap, so its slider is off while it's on). Every change is reported at
 * once; the app redraws the crosshair and saves it. "Copy" puts the settings
 * (JSON) on the clipboard, to paste into a chat or `DEFAULT_CROSSHAIR`.
 */
export class CrosshairEditor {
  readonly element: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly sliders: SliderRow[] = [];
  private readonly center: HTMLSelectElement;
  private readonly barrel: HTMLSelectElement;
  private readonly slashes: HTMLInputElement;
  private readonly even: HTMLInputElement;

  constructor(
    private look: CrosshairStyle,
    private readonly onChange: (look: CrosshairStyle) => void,
  ) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.element = document.createElement('div');
    this.element.className = 'crosshair-editor';
    const title = document.createElement('div');
    title.className = 'crosshair-editor-title';
    title.textContent = 'CROSSHAIR';
    this.element.append(title);

    this.center = select(['none', 'dot', 'cross'], () => {
      this.change({ ...this.look, marks: { ...this.look.marks, center: centerOf(this.center) } });
    });
    this.barrel = select(['cross', 'dot'], () => {
      this.change({ ...this.look, marks: { ...this.look.marks, barrel: barrelOf(this.barrel) } });
    });
    this.slashes = checkbox(() => {
      this.change({ ...this.look, marks: { ...this.look.marks, slashes: this.slashes.checked } });
    });
    this.even = checkbox(() => {
      this.change({
        ...this.look,
        gauges: { ...this.look.gauges, evenSpacing: this.even.checked },
      });
    });

    for (const group of ['ring', 'gauges', 'marks'] as const) {
      this.element.append(groupHeading(GROUP_LABELS[group]));
      for (const spec of NUMBER_SPECS.filter((candidate) => candidate.group === group)) {
        this.element.append(this.slider(spec));
      }
      if (group === 'gauges') {
        this.element.append(checkRow('Even spacing (solves the gap)', this.even));
      }
      if (group === 'marks') {
        this.element.append(
          selectRow('Center', this.center),
          selectRow('Barrel', this.barrel),
          checkRow('Slashes', this.slashes),
        );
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
    for (const row of this.sliders) {
      const value = numberOf(this.look, row.spec);
      row.input.value = String(value);
      row.value.textContent = formatValue(value);
      row.input.disabled = row.spec.key === 'gap' && this.look.gauges.evenSpacing;
    }
    this.center.value = this.look.marks.center;
    this.barrel.value = this.look.marks.barrel;
    this.slashes.checked = this.look.marks.slashes;
    this.even.checked = this.look.gauges.evenSpacing;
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
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Reset to default';
    reset.addEventListener('click', () => {
      this.change(DEFAULT_CROSSHAIR);
      reset.blur();
    });
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy settings';
    copy.addEventListener('click', () => {
      void navigator.clipboard.writeText(serializeStyle(this.look)).then(
        () => flash(copy, 'Copied'),
        () => flash(copy, 'Copy failed'),
      );
      copy.blur();
    });
    row.append(reset, copy);
    return row;
  }
}

function groupHeading(text: string): HTMLDivElement {
  const heading = document.createElement('div');
  heading.className = 'crosshair-editor-group';
  heading.textContent = text;
  return heading;
}

function select(values: readonly string[], onChange: () => void): HTMLSelectElement {
  const element = document.createElement('select');
  for (const value of values) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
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

function centerOf(element: HTMLSelectElement): CrosshairStyle['marks']['center'] {
  const value = element.value;
  return value === 'dot' || value === 'cross' ? value : 'none';
}

function barrelOf(element: HTMLSelectElement): CrosshairStyle['marks']['barrel'] {
  return element.value === 'dot' ? 'dot' : 'cross';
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
