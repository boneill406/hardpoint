const CSS = `
.coop-status { position: fixed; left: 50%; top: 52px; transform: translateX(-50%); z-index: 45;
  padding: 6px 12px; pointer-events: none; font: 600 13px/1.3 ui-monospace, Menlo, monospace;
  color: #f2e6b8; background: rgba(14, 16, 15, 0.78); border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 4px; text-align: center; max-width: 80vw; }
.coop-status.bad { color: #ff8a70; border-color: #ff6a50; }
.coop-status[hidden], .coop-tag[hidden] { display: none; }
.coop-tag { position: fixed; z-index: 40; transform: translate(-50%, -100%); pointer-events: none;
  font: 700 12px/1 ui-monospace, Menlo, monospace; color: #c8f0a8; letter-spacing: 0.08em;
  text-shadow: 0 1px 0 #000, 0 0 6px rgba(0, 0, 0, 0.8); }
`;

/** A screen point, in CSS pixels from the top left. */
export interface TagPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Co-op's words on screen (ADR-0010): a line at the top while waiting for the
 * other player, if they leave, or if the two games drift apart; and a tag
 * ("P2") over the other player's tank, so you can tell it from yours.
 */
export class CoopStatus {
  private readonly style = document.createElement('style');
  private readonly line = document.createElement('div');
  private readonly tag = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.line.className = 'coop-status';
    this.line.hidden = true;
    this.tag.className = 'coop-tag';
    this.tag.hidden = true;
    parent.append(this.line, this.tag);
  }

  /** The top line; undefined hides it. `bad` for trouble (left, out of sync). */
  show(text: string | undefined, bad = false): void {
    this.line.hidden = text === undefined;
    this.line.textContent = text ?? '';
    this.line.classList.toggle('bad', bad);
  }

  /** The other player's tag at `at` (above their tank), or hidden. */
  placeTag(label: string, at: TagPoint | undefined): void {
    this.tag.hidden = at === undefined;
    if (at !== undefined) {
      this.tag.textContent = label;
      this.tag.style.left = `${at.x}px`;
      this.tag.style.top = `${at.y}px`;
    }
  }
}
