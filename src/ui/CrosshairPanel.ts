const CSS = `
.crosshair-panel { position: fixed; top: 12px; right: 12px; z-index: 55; width: 250px; padding: 4px 12px 10px;
  color: #e6e6dc; font: 12px/1.35 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.94); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 4px;
  max-height: calc(100vh - 24px); overflow-y: auto; box-sizing: border-box; }
.crosshair-panel[hidden] { display: none; }
.crosshair-panel label { display: grid; grid-template-columns: 80px 1fr; align-items: center; gap: 8px; padding: 4px 0; }
.crosshair-panel select { width: 100%; min-width: 0; font: inherit; color: #e6e6dc; background: #22241f;
  border: 1px solid rgba(255, 255, 255, 0.2); padding: 2px 4px; }
`;

/** Keys that work the menu behind the panel, even with one of its controls focused. */
const PASSES = new Set(['Escape']);

/**
 * Holds the crosshair editor beside the pause menu (garage plan step 1). There
 * is one editor: while the panel is open it is here, and closing it puts it
 * back where it lives (`home`: the playground's weapon picker), if anywhere.
 */
export class CrosshairPanel {
  private readonly root: HTMLDivElement;

  constructor(
    parent: HTMLElement,
    private readonly editor: HTMLDetailsElement,
    private readonly home: ((editor: HTMLElement) => void) | undefined,
  ) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root = document.createElement('div');
    this.root.className = 'crosshair-panel';
    this.root.hidden = true;
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup'] as const) {
      this.root.addEventListener(type, (event) => {
        if (!(event instanceof KeyboardEvent && PASSES.has(event.code))) {
          event.stopPropagation(); // the panel's own: not the menu's or the game's
        }
      });
    }
    parent.append(this.root);
    home?.(editor);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  setOpen(open: boolean): void {
    if (open === this.open) {
      return;
    }
    this.root.hidden = !open;
    if (open) {
      this.root.append(this.editor);
      this.editor.open = true;
    } else {
      this.home?.(this.editor);
    }
  }
}
