/** How long a message shows (s), and over how much of the end it fades. */
const TOAST = { seconds: 1.6, fade: 0.4 } as const;

/**
 * A short message low in the middle of the screen (walker spike: "Sentry
 * deployment obstructed"). One at a time; a new one replaces the last. HTML
 * over the canvas, read-only. It fades by color alpha, not `opacity`
 * (Safari stale paint, M3-6).
 */
export class Toast {
  private readonly element: HTMLDivElement;
  private left = 0;

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    Object.assign(this.element.style, {
      position: 'fixed',
      left: '50%',
      bottom: '22%',
      transform: 'translateX(-50%)',
      padding: '6px 14px',
      font: 'bold 16px/1.2 ui-monospace, Menlo, monospace',
      letterSpacing: '0.04em',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
      display: 'none',
    });
    parent.append(this.element);
  }

  show(text: string): void {
    this.element.textContent = text;
    this.left = TOAST.seconds;
    this.paint(1);
    this.element.style.display = 'block';
  }

  /** Once per frame. */
  update(frameSeconds: number): void {
    if (this.left <= 0) {
      return;
    }
    this.left -= frameSeconds;
    if (this.left <= 0) {
      this.element.style.display = 'none';
      return;
    }
    this.paint(Math.min(1, this.left / TOAST.fade));
  }

  dispose(): void {
    this.element.remove();
  }

  private paint(alpha: number): void {
    const a = alpha.toFixed(3);
    this.element.style.color = `rgba(255, 214, 140, ${a})`;
    this.element.style.background = `rgba(20, 18, 16, ${(alpha * 0.7).toFixed(3)})`;
  }
}
