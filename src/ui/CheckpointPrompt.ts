import { CHECKPOINT_KEYS } from '../input/bindings';

const CSS = `
.checkpoint { position: fixed; left: 50%; top: 38%; transform: translateX(-50%); z-index: 47;
  padding: 12px 16px; text-align: center; color: #e6e6dc; font: 13px/1.4 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.88); border: 1px solid rgba(159, 239, 122, 0.5); border-radius: 4px; }
.checkpoint[hidden] { display: none; }
.checkpoint p { margin: 0 0 10px; }
.checkpoint button { font: inherit; margin: 0 5px; padding: 6px 12px; cursor: pointer; color: #e6e6dc;
  background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.25); }
.checkpoint button.go { background: #9fef7a; color: #141414; border-color: #9fef7a; }
`;

/**
 * The choice at an endless run's checkpoint: keep going, or end the run
 * here as a victory. Enter or Backspace, or a click; in co-op whichever
 * player answers first answers for both. Clicks and keys on it stay out of
 * the game.
 */
export class CheckpointPrompt {
  private readonly style = document.createElement('style');
  private readonly root = document.createElement('div');
  private readonly text = document.createElement('p');
  private open = false;
  private readonly onKey = (event: KeyboardEvent): void => {
    if (!this.open || event.repeat) {
      return;
    }
    if (event.code === CHECKPOINT_KEYS.keepGoing) {
      event.preventDefault();
      this.answer(true);
    } else if (event.code === CHECKPOINT_KEYS.end) {
      event.preventDefault();
      this.answer(false);
    }
  };

  constructor(
    parent: HTMLElement,
    private readonly onChoice: (keepGoing: boolean) => void,
  ) {
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root.className = 'checkpoint';
    this.root.hidden = true;
    const go = this.button('Keep going', ' (Enter)', 'go', () => this.answer(true));
    const end = this.button('End run', ' (Backspace)', '', () => this.answer(false));
    this.root.append(this.text, go, end);
    for (const type of ['pointerdown', 'pointerup'] as const) {
      this.root.addEventListener(type, (event) => event.stopPropagation());
    }
    parent.append(this.root);
    window.addEventListener('keydown', this.onKey);
  }

  /** Once a frame: shown at a checkpoint (after `wave`), hidden otherwise. */
  update(wave: number | undefined): void {
    const open = wave !== undefined;
    if (open && !this.open) {
      this.text.textContent = `Wave ${wave} cleared: armor full, weapons fresh. The waves get harder from here.`;
    }
    this.open = open;
    this.root.hidden = !open;
  }

  /** The pad's A: keep going. Nothing while it isn't up. */
  accept(): void {
    this.answer(true);
  }

  private answer(keepGoing: boolean): void {
    if (this.open) {
      this.open = false;
      this.root.hidden = true;
      this.onChoice(keepGoing);
    }
  }

  private button(
    text: string,
    key: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = document.createElement('button');
    const hint = document.createElement('span');
    hint.className = 'key-hint'; // not on a phone
    hint.textContent = key;
    button.append(text, hint);
    button.className = className;
    button.addEventListener('click', () => {
      onClick();
      button.blur();
    });
    return button;
  }
}
