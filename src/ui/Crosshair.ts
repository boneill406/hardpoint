import type { ScreenXY } from './edgeArrow';

const CSS = `
.crosshair { position: fixed; left: 0; top: 0; pointer-events: none; }
.crosshair[hidden] { display: none; }
.crosshair-aim { width: 30px; height: 30px; }
.crosshair-barrel { width: 8px; height: 8px; border-radius: 50%; background: #f2e6b8;
  box-shadow: 0 0 0 1px #141414; }
`;

const RETICLE = `
<svg viewBox="0 0 30 30" width="30" height="30" style="display:block;overflow:visible">
  <circle cx="15" cy="15" r="9" fill="none" stroke="#141414" stroke-width="4"/>
  <circle cx="15" cy="15" r="9" fill="none" stroke="#f2e6b8" stroke-width="2"/>
  <g stroke="#141414" stroke-width="4" stroke-linecap="round">
    <line x1="15" y1="0" x2="15" y2="5"/><line x1="15" y1="25" x2="15" y2="30"/>
    <line x1="0" y1="15" x2="5" y2="15"/><line x1="25" y1="15" x2="30" y2="15"/>
  </g>
  <g stroke="#f2e6b8" stroke-width="2" stroke-linecap="round">
    <line x1="15" y1="0" x2="15" y2="5"/><line x1="15" y1="25" x2="15" y2="30"/>
    <line x1="0" y1="15" x2="5" y2="15"/><line x1="25" y1="15" x2="30" y2="15"/>
  </g>
</svg>`;

/**
 * The player's crosshair (M5-7, Brendan): a reticle on the ground where you are
 * aiming (the mouse point, or the stick's aim point), and a small dot where the
 * barrel points right now, so you can see the turret catching up. HTML over
 * the canvas, read-only; hidden outside play.
 */
export class Crosshair {
  private readonly style: HTMLStyleElement;
  private readonly aim: HTMLDivElement;
  private readonly barrel: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.aim = document.createElement('div');
    this.aim.className = 'crosshair crosshair-aim';
    this.aim.innerHTML = RETICLE;
    this.barrel = document.createElement('div');
    this.barrel.className = 'crosshair crosshair-barrel';
    parent.append(this.barrel, this.aim);
    this.update(undefined, undefined);
  }

  /** Once per frame: where the aim and the barrel are on screen (undefined hides each). */
  update(aim: ScreenXY | undefined, barrel: ScreenXY | undefined): void {
    place(this.aim, aim);
    place(this.barrel, barrel);
  }

  dispose(): void {
    this.aim.remove();
    this.barrel.remove();
    this.style.remove();
  }
}

function place(element: HTMLDivElement, at: ScreenXY | undefined): void {
  element.hidden = at === undefined;
  if (at !== undefined) {
    element.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
  }
}
