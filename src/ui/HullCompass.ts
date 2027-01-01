/** Your vehicle from above, nose up: two pictures centered on the turret's pivot (`Renderer.vehicleTopView`). */
export interface CompassPicture {
  /** Image URLs: the hull (tracks or wheels too), and the turret, barrel up. */
  readonly hull: string;
  readonly turret: string | undefined;
  /** Half each square picture's side, and how far the vehicle reaches from the pivot (u). */
  readonly half: number;
  readonly radius: number;
}

const SVG = 'http://www.w3.org/2000/svg';
/** How far (SVG units, rim at 30) the vehicle may reach from the center, inside the front triangle. */
const FIT = 21;

/**
 * Which way the hull points against where you look: in first person
 * you can't see it, and driving needs it. Your vehicle from above (C10):
 * your view is always up, the way the turret points; the hull turns under
 * it, a triangle on the rim at its front.
 */
export class HullCompass {
  private readonly root = document.createElement('div');
  private readonly hull: SVGGElement;
  private readonly hullBody: SVGGElement;
  private readonly turret: SVGGElement;

  constructor(parent: HTMLElement) {
    this.root.className = 'hull-compass';
    Object.assign(this.root.style, {
      position: 'fixed',
      left: '300px', // beside the weapon panel, clear of the gun
      bottom: '16px',
      pointerEvents: 'none',
    });
    // Drawn shapes until `show` gives it your vehicle's own pictures.
    this.root.innerHTML = `
      <svg viewBox="-32 -32 64 64" width="88" height="88" style="display:block">
        <circle r="30" fill="rgba(46,48,44,0.62)" stroke="rgba(242,230,184,0.45)"/>
        <g data-part="hull">
          <path d="M0 -30 L-6 -21 H6 Z" fill="#f2e6b8"/>
          <g data-part="hull-body">
            <rect x="-12" y="-15" width="6" height="30" rx="1.5" fill="#6b7073" stroke="#f2e6b8"/>
            <rect x="6" y="-15" width="6" height="30" rx="1.5" fill="#6b7073" stroke="#f2e6b8"/>
            <rect x="-7" y="-13" width="14" height="26" rx="2" fill="rgba(115,204,255,0.8)" stroke="#141414"/>
          </g>
        </g>
        <g data-part="turret">
          <rect x="-1.6" y="-21" width="3.2" height="16" fill="#cfe9f7" stroke="#141414" stroke-width="0.8"/>
          <circle r="6" fill="#cfe9f7" stroke="#141414"/>
        </g>
      </svg>`;
    this.hull = this.part('hull');
    this.hullBody = this.part('hull-body');
    this.turret = this.part('turret');
    this.update(undefined);
    parent.append(this.root);
  }

  /** Draws `picture` (your vehicle from above) in place of the drawn shapes. */
  show(picture: CompassPicture): void {
    const scale = picture.radius > 0 ? FIT / picture.radius : 1;
    const size = picture.half * scale;
    this.hullBody.replaceChildren(image(picture.hull, size));
    this.turret.replaceChildren(
      ...(picture.turret === undefined ? [] : [image(picture.turret, size)]),
    );
  }

  /** `angle`: the hull's heading minus the view's (rad, clockwise); undefined hides it. */
  update(angle: number | undefined): void {
    this.root.style.display = angle === undefined ? 'none' : 'block';
    if (angle !== undefined) {
      this.hull.setAttribute('transform', `rotate(${(angle * 180) / Math.PI})`);
    }
  }

  private part(name: string): SVGGElement {
    const found = this.root.querySelector(`[data-part="${name}"]`);
    if (!(found instanceof SVGGElement)) {
      throw new Error(`Hull compass is missing its ${name}`);
    }
    return found;
  }
}

/** A square picture `size` SVG units from the center each way. */
function image(src: string, size: number): SVGImageElement {
  const element = document.createElementNS(SVG, 'image');
  element.setAttribute('href', src);
  element.setAttribute('x', String(-size));
  element.setAttribute('y', String(-size));
  element.setAttribute('width', String(2 * size));
  element.setAttribute('height', String(2 * size));
  return element;
}
