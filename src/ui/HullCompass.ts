/**
 * Which way the hull points against where you look: in first person
 * you can't see it, and driving needs it. Your view is always up, the way
 * the turret points; the hull turns under it.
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
    // The tank seen from above: its hull and tracks turn with the hull, a triangle at the
    // rim marks its front (C10), and the turret on top always points up, where you look.
    this.root.innerHTML = `
      <svg viewBox="-32 -32 64 64" width="72" height="72" style="display:block">
        <circle r="30" fill="rgba(20,20,20,0.55)" stroke="rgba(242,230,184,0.4)"/>
        <g>
          <path d="M0 -30 L-6 -21 H6 Z" fill="#f2e6b8"/>
          <rect x="-12" y="-15" width="6" height="30" rx="1.5" fill="#2b2e30" stroke="#141414"/>
          <rect x="6" y="-15" width="6" height="30" rx="1.5" fill="#2b2e30" stroke="#141414"/>
          <rect x="-7" y="-13" width="14" height="26" rx="2" fill="rgba(115,204,255,0.8)" stroke="#141414"/>
        </g>
        <rect x="-1.6" y="-21" width="3.2" height="16" fill="#cfe9f7" stroke="#141414" stroke-width="0.8"/>
        <circle r="6" fill="#cfe9f7" stroke="#141414"/>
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
