import { WEAPON_PICKER_KEY } from '../input/bindings';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';

const CSS = `
.weapon-picker { position: fixed; top: 12px; right: 12px; z-index: 55; width: 250px; padding: 10px 12px;
  color: #e6e6dc; font: 12px/1.35 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.94); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 4px;
  max-height: calc(100vh - 24px); overflow-y: auto; box-sizing: border-box; }
.weapon-picker[hidden] { display: none; }
.weapon-picker-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
.weapon-picker-title { font-weight: 700; letter-spacing: 0.12em; color: #f2e6b8; }
.weapon-picker-hint { opacity: 0.6; font-size: 11px; }
.weapon-picker label { display: grid; grid-template-columns: 80px 1fr; align-items: center; gap: 8px; padding: 4px 0; }
.weapon-picker select { font: inherit; color: #e6e6dc; background: #22241f;
  border: 1px solid rgba(255, 255, 255, 0.2); padding: 2px 4px; }
.weapon-picker-note { margin-top: 6px; font-size: 10.5px; opacity: 0.55; }
`;

const SLOTS: readonly { readonly slot: WeaponSlot; readonly label: string }[] = [
  { slot: 'primary', label: 'Primary' },
  { slot: 'secondary', label: 'Secondary' },
  { slot: 'utility', label: 'Utility' },
];

/** One weapon the picker offers. */
export interface WeaponOption {
  readonly id: string;
  readonly name: string;
  /** The slots of this vehicle that can carry it (`slotsOn`): right kind, and a hardpoint big enough (P36). */
  readonly slots: readonly WeaponSlot[];
  /** Slots of the right kind that can't carry it, and why: listed there, grayed out (P42). */
  readonly blocked: Partial<Record<WeaponSlot, string>>;
}

/**
 * Debug weapon picker (walker spike, temporary): choose the player's primary
 * and secondary weapon from every weapon def, mid-run, no restart. Open and
 * close with L. A change is reported at once; the app turns it into a refit
 * the simulation applies on its next tick. Keys and clicks inside it never
 * reach the game. Each slot lists what its hardpoint can carry; utility takes
 * only deployables (Brendan).
 */
export class WeaponPicker {
  private readonly root: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly selects = new Map<WeaponSlot, HTMLSelectElement>();
  /** The slots' rows, rebuilt when the weapons on offer change (`setChoices`). */
  private readonly rows: HTMLDivElement;
  /** Whether L opens it: always in the playground; outside it, once a weapon is unlocked. */
  private available = true;

  constructor(
    parent: HTMLElement,
    private options: readonly WeaponOption[],
    private readonly onPick: (slot: WeaponSlot, weaponId: string) => void,
    /** The line under the weapons. */
    private readonly note = 'Debug: swaps at once, kept on restart. Grayed-out weapons don’t suit this vehicle.',
  ) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root = document.createElement('div');
    this.root.className = 'weapon-picker';
    this.root.hidden = true;
    this.rows = document.createElement('div');
    this.buildHead();
    this.root.append(this.rows);
    this.build(options);
    this.isolate();
    parent.append(this.root);
    window.addEventListener('keydown', (event) => {
      if (event.code === WEAPON_PICKER_KEY && !event.repeat) {
        this.toggle();
      }
    });
  }

  /** Shows what is fitted now (a new run, or after a pick). */
  show(fitted: Partial<Record<WeaponSlot, string>>): void {
    for (const [slot, select] of this.selects) {
      const id = fitted[slot];
      if (id !== undefined) {
        select.value = id;
      }
    }
  }

  /** Adds a section under the weapons (the crosshair editor, P8); it shares the panel's key and click isolation. */
  addSection(section: HTMLElement): void {
    this.root.append(section);
  }

  /** Another vehicle, which carries other weapons; `setChoices` then shows them. */
  setOptions(options: readonly WeaponOption[]): void {
    this.options = options;
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden || !this.available;
  }

  /**
   * Offers only `allowed` weapons (ids), or every one when undefined, and
   * whether the picker opens at all (outside the playground, the unlocks).
   */
  setChoices(allowed: ReadonlySet<string> | undefined, available: boolean): void {
    this.available = available;
    if (!available) {
      this.root.hidden = true;
    }
    const fitted = new Map([...this.selects].map(([slot, select]) => [slot, select.value]));
    this.selects.clear();
    this.rows.replaceChildren();
    this.build(
      allowed === undefined
        ? this.options
        : this.options.filter((option) => allowed.has(option.id)),
    );
    for (const [slot, select] of this.selects) {
      const id = fitted.get(slot);
      if (id !== undefined) {
        select.value = id;
      }
    }
  }

  dispose(): void {
    this.root.remove();
    this.style.remove();
  }

  private buildHead(): void {
    const head = document.createElement('div');
    head.className = 'weapon-picker-head';
    head.innerHTML =
      '<span class="weapon-picker-title">WEAPONS</span><span class="weapon-picker-hint">L to close</span>';
    this.root.append(head);
  }

  private build(options: readonly WeaponOption[]): void {
    for (const { slot, label } of SLOTS) {
      const fitting = options.filter((candidate) => candidate.slots.includes(slot));
      if (fitting.length === 0) {
        continue; // this vehicle has no such hardpoint
      }
      const row = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = label;
      const select = document.createElement('select');
      for (const option of fitting) {
        const element = document.createElement('option');
        element.value = option.id;
        element.textContent = option.name;
        select.append(element);
      }
      for (const option of options) {
        const reason = option.blocked[slot];
        if (reason !== undefined) {
          const element = document.createElement('option');
          element.disabled = true;
          element.textContent = `${option.name} (${reason})`;
          select.append(element);
        }
      }
      select.addEventListener('change', () => {
        this.onPick(slot, select.value);
        select.blur(); // hand the keyboard back to the game
      });
      row.append(name, select);
      this.rows.append(row);
      this.selects.set(slot, select);
    }
    const note = document.createElement('div');
    note.className = 'weapon-picker-note';
    note.textContent = this.note;
    this.rows.append(note);
  }

  /** Keys and clicks inside the picker stay out of the game (the L toggle still works). */
  private isolate(): void {
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup'] as const) {
      this.root.addEventListener(type, (event) => {
        if (
          event instanceof KeyboardEvent &&
          event.code === WEAPON_PICKER_KEY &&
          type === 'keydown'
        ) {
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
