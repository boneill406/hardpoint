/** A dark sheet over the game and under the menus: the menu battle's picture comes and goes behind it. */
export class Fade {
  private readonly element: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    Object.assign(this.element.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      display: 'none',
    });
    parent.append(this.element);
  }

  /** `dark` 0 … 1. */
  set(dark: number): void {
    this.element.style.display = dark > 0 ? 'block' : 'none';
    this.element.style.background = `rgba(16, 17, 14, ${dark.toFixed(3)})`;
  }
}
