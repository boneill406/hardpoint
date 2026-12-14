import type { ScreenXY } from './edgeArrow';

/** What the aim line draws this frame, in CSS pixels. */
export interface AimLineShape {
  /** The gun's muzzle. */
  readonly from: ScreenXY;
  /** Where a shot along the aim would first hit, if short of the crosshair. */
  readonly obstacle: ScreenXY | undefined;
  /** The crosshair. */
  readonly to: ScreenXY;
  /** A lobbed weapon's flight to where it lands, if one is fitted. */
  readonly arc: readonly ScreenXY[] | undefined;
  /** The pad range, shown briefly beside the crosshair after it changes ("10 u"). */
  readonly rangeLabel: string | undefined;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Line colors: the crosshair's cream on a dark edge, solid then fainter dotted. */
const STROKE = {
  solid: 'rgba(242, 230, 184, 0.7)',
  dotted: 'rgba(242, 230, 184, 0.45)',
  edge: 'rgba(20, 20, 20, 0.45)',
};

/**
 * The pad's aim line (P6, Brendan): from the gun to the crosshair, solid up
 * to the first thing a shot would hit and dotted beyond it, so you see where
 * the shot really goes; with a lobbed weapon fitted, a dotted arc to where it
 * would land. Pad only (the mouse needs none). An SVG over the canvas,
 * redrawn every frame; plain strokes, no CSS filters or opacity (Safari stale
 * paint on moving overlays).
 */
export class AimLine {
  private readonly svg: SVGSVGElement;
  private readonly solidEdge: SVGPolylineElement;
  private readonly solid: SVGPolylineElement;
  private readonly dotted: SVGPolylineElement;
  private readonly arc: SVGPolylineElement;
  private readonly label: SVGTextElement;

  constructor(parent: HTMLElement) {
    this.svg = document.createElementNS(SVG_NS, 'svg');
    Object.assign(this.svg.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      overflow: 'visible',
    });
    this.solidEdge = this.line(STROKE.edge, 3.5);
    this.solid = this.line(STROKE.solid, 1.5);
    this.dotted = this.line(STROKE.dotted, 1.5, '2 6');
    this.arc = this.line(STROKE.dotted, 1.5, '3 5');
    this.label = document.createElementNS(SVG_NS, 'text');
    this.label.setAttribute('fill', STROKE.solid);
    this.label.setAttribute('stroke', STROKE.edge);
    this.label.setAttribute('stroke-width', '3');
    this.label.setAttribute('paint-order', 'stroke');
    this.label.style.font = 'bold 12px ui-monospace, Menlo, monospace';
    this.svg.append(this.solidEdge, this.solid, this.dotted, this.arc, this.label);
    parent.append(this.svg);
    this.update(undefined);
  }

  /** Draws `shape`, or hides the line (mouse play, menus). */
  update(shape: AimLineShape | undefined): void {
    this.svg.style.display = shape === undefined ? 'none' : 'block';
    if (shape === undefined) {
      return;
    }
    const stop = shape.obstacle ?? shape.to;
    setPoints(this.solidEdge, [shape.from, stop]);
    setPoints(this.solid, [shape.from, stop]);
    setPoints(this.dotted, shape.obstacle === undefined ? [] : [shape.obstacle, shape.to]);
    setPoints(this.arc, shape.arc ?? []);
    this.label.textContent = shape.rangeLabel ?? '';
    this.label.setAttribute('x', String(shape.to.x + 20));
    this.label.setAttribute('y', String(shape.to.y - 14));
  }

  dispose(): void {
    this.svg.remove();
  }

  private line(stroke: string, width: number, dash?: string): SVGPolylineElement {
    const line = document.createElementNS(SVG_NS, 'polyline');
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', stroke);
    line.setAttribute('stroke-width', String(width));
    line.setAttribute('stroke-linecap', 'round');
    if (dash !== undefined) {
      line.setAttribute('stroke-dasharray', dash);
    }
    return line;
  }
}

function setPoints(line: SVGPolylineElement, points: readonly ScreenXY[]): void {
  line.setAttribute('points', points.map((point) => `${point.x},${point.y}`).join(' '));
}
