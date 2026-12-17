/**
 * Where the cursor is while it steers the view (spike): the game hides the
 * system cursor, and how far it sits from the middle is how fast you turn.
 * The two faint lines mark the still zone.
 */
export class SteerDot {
  private readonly dot = document.createElement('div');
  private readonly zone = document.createElement('div');

  constructor(parent: HTMLElement, still: number) {
    Object.assign(this.zone.style, {
      position: 'fixed',
      left: `${50 - still * 50}%`,
      width: `${still * 100}%`,
      top: '42%',
      height: '16%',
      boxSizing: 'border-box',
      borderLeft: '1px solid rgba(242,230,184,0.25)',
      borderRight: '1px solid rgba(242,230,184,0.25)',
      pointerEvents: 'none',
    });
    Object.assign(this.dot.style, {
      position: 'fixed',
      width: '8px',
      height: '8px',
      margin: '-4px 0 0 -4px',
      borderRadius: '50%',
      background: 'rgba(115,204,255,0.8)',
      border: '1px solid #141414',
      pointerEvents: 'none',
    });
    parent.append(this.zone, this.dot);
    this.update(undefined);
  }

  /** `at`: -1 … 1 from the middle, right and up positive; undefined hides it. */
  update(at: { readonly x: number; readonly y: number } | undefined): void {
    const display = at === undefined ? 'none' : 'block';
    this.zone.style.display = display;
    this.dot.style.display = display;
    if (at !== undefined) {
      this.dot.style.left = `${50 + at.x * 50}%`;
      this.dot.style.top = `${50 - at.y * 50}%`;
    }
  }
}
