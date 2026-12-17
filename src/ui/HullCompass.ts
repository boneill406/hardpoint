/**
 * Which way the hull points against where you look (spike): in first person
 * you can't see it, and driving needs it. The wedge is your view, always up.
 */
export class HullCompass {
  private readonly root = document.createElement('div');
  private readonly hull: SVGElement;

  constructor(parent: HTMLElement) {
    Object.assign(this.root.style, {
      position: 'fixed',
      left: '300px', // beside the weapon panel, clear of the gun
      bottom: '16px',
      pointerEvents: 'none',
    });
    this.root.innerHTML = `
      <svg viewBox="-32 -32 64 64" width="72" height="72" style="display:block">
        <circle r="30" fill="rgba(20,20,20,0.55)" stroke="rgba(242,230,184,0.4)"/>
        <path d="M0 0 L-13 -26 A29 29 0 0 1 13 -26 Z" fill="rgba(242,230,184,0.25)"/>
        <g><path d="M0 -17 L9 -9 V15 H-9 V-9 Z" fill="rgba(115,204,255,0.75)" stroke="#141414"/></g>
        <circle r="2.5" fill="#f2e6b8"/>
      </svg>`;
    const hull = this.root.querySelector('g');
    if (hull === null) {
      throw new Error('Hull compass is missing its hull');
    }
    this.hull = hull;
    this.update(undefined);
    parent.append(this.root);
  }

  /** `angle`: the hull's heading minus the view's (rad, clockwise); undefined hides it. */
  update(angle: number | undefined): void {
    this.root.style.display = angle === undefined ? 'none' : 'block';
    if (angle !== undefined) {
      this.hull.setAttribute('transform', `rotate(${(angle * 180) / Math.PI})`);
    }
  }
}
