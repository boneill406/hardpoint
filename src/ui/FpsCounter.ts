import { FrameStats } from './FrameStats';

/**
 * Frame rate in the top-left corner (Brendan, for judging the cost of shadows,
 * bloom and silhouettes): average fps and the slowest frame of each half
 * second. Red below 50 fps.
 */
export class FpsCounter {
  private readonly element: HTMLDivElement;
  private readonly stats = new FrameStats();

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    Object.assign(this.element.style, {
      position: 'fixed',
      left: '10px',
      top: '8px',
      font: '11px/1.2 ui-monospace, Menlo, monospace',
      color: '#e6e6dc',
      textShadow: '0 1px 2px #000',
      pointerEvents: 'none',
      opacity: '0.85',
    });
    this.element.textContent = '— fps';
    parent.append(this.element);
  }

  /** Once per frame with real elapsed seconds. */
  update(frameSeconds: number): void {
    const reading = this.stats.add(frameSeconds);
    if (reading === undefined) {
      return;
    }
    this.element.textContent = `${Math.round(reading.fps)} fps · worst ${reading.worstMs.toFixed(1)} ms`;
    this.element.style.color = reading.fps < 50 ? '#ff6a50' : '#e6e6dc';
  }

  dispose(): void {
    this.element.remove();
  }
}
