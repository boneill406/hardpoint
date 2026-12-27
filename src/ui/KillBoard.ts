import type { MenuPicture } from './MenuScreen';

const CSS = `
.kill-board { position: fixed; left: 50%; top: 18%; transform: translateX(-50%); z-index: 46;
  min-width: 320px; padding: 10px 14px; pointer-events: none; color: #e6e6dc;
  font: 13px/1.3 ui-monospace, Menlo, monospace; background: rgba(14, 16, 15, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 4px; }
.kill-board[hidden] { display: none; }
.kill-board h3 { margin: 0 0 8px; font-size: 12px; letter-spacing: 0.14em; color: #f2e6b8; font-weight: 700; }
.kill-row { display: flex; align-items: center; gap: 12px; padding: 6px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.1); }
.kill-row .who { width: 92px; font-weight: 700; }
.kill-row .who.you { color: #c8f0a8; }
.kill-row .total { width: 34px; text-align: right; font-size: 18px; font-weight: 700; }
.kill-row .kinds { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
.kill-kind { display: flex; align-items: flex-end; gap: 3px; }
.kill-kind img { display: block; }
.kill-kind span { opacity: 0.85; }
`;

/** How big the board's pictures are drawn: px per u (the summary's are 24). */
const PICTURE_SCALE = 11;

/** One player's line: who, how many kills, and a picture of each kind with its count. */
export interface KillBoardRow {
  readonly who: string;
  readonly you: boolean;
  readonly kills: number;
  /** Each kind destroyed, weakest first; `note` is "×3". */
  readonly kinds: readonly MenuPicture[];
}

/**
 * The scoreboard while Tab is held: each player's kills, by kind of enemy
 * with its picture (the summary's, `VehicleProfiles`). Redrawn only when it
 * changes, so holding Tab costs nothing per frame.
 */
export class KillBoard {
  private readonly style = document.createElement('style');
  private readonly root = document.createElement('div');
  private shown = '';

  constructor(parent: HTMLElement) {
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root.className = 'kill-board';
    this.root.hidden = true;
    parent.append(this.root);
  }

  /** Once a frame: the rows to show, or undefined to hide it. */
  update(heading: string, rows: readonly KillBoardRow[] | undefined): void {
    this.root.hidden = rows === undefined;
    if (rows === undefined) {
      return;
    }
    const key = JSON.stringify([
      heading,
      rows.map((row) => [row.who, row.kills, row.kinds.map((k) => k.note + k.name)]),
    ]);
    if (key === this.shown) {
      return;
    }
    this.shown = key;
    this.root.replaceChildren(this.title(heading), ...rows.map((row) => this.row(row)));
  }

  private title(text: string): HTMLElement {
    const heading = document.createElement('h3');
    heading.textContent = text;
    return heading;
  }

  private row({ who, you, kills, kinds }: KillBoardRow): HTMLElement {
    const line = document.createElement('div');
    line.className = 'kill-row';
    const name = document.createElement('div');
    name.className = you ? 'who you' : 'who';
    name.textContent = who;
    const total = document.createElement('div');
    total.className = 'total';
    total.textContent = String(kills);
    const list = document.createElement('div');
    list.className = 'kinds';
    for (const kind of kinds) {
      const item = document.createElement('div');
      item.className = 'kill-kind';
      item.title = kind.name;
      const image = document.createElement('img');
      image.src = kind.src;
      image.width = Math.round(kind.width * PICTURE_SCALE);
      image.height = Math.round(kind.height * PICTURE_SCALE);
      const count = document.createElement('span');
      count.textContent = kind.note;
      item.append(image, count);
      list.append(item);
    }
    line.append(name, total, list);
    return line;
  }
}
