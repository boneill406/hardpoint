import { clipToCircle } from './aimLineClip';
import type { ScreenXY } from './edgeArrow';

/** One aim path, in CSS pixels: a gun's straight line or a lobbed weapon's arc. */
export interface AimPath {
  /** From the muzzle to where the shot stops: the first obstacle, or the crosshair. */
  readonly clear: readonly ScreenXY[];
  /** Past an obstacle on to the crosshair (empty if nothing is in the way): drawn gray. */
  readonly blocked: readonly ScreenXY[];
  /** The trigger buttons it's for ("RT LT", "LMB"), shown when more than one path is drawn. */
  readonly tag: string | undefined;
}

/** What the aim line draws this frame. */
export interface AimLineShape {
  readonly paths: readonly AimPath[];
  /** The crosshair, for the range label; the paths stop at its inner circle. */
  readonly to: ScreenXY;
  /** The reticle's inner circle (px, to its outer edge): every path is cut where it enters it (P11). */
  readonly stopRadius: number;
  /** The pad range, shown briefly beside the crosshair after it changes ("10 u"). */
  readonly rangeLabel: string | undefined;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Dotted cream on a dark edge where the shot goes; gray past an obstacle (Brendan, P6b). */
const STROKE = {
  clear: 'rgba(242, 230, 184, 0.8)',
  blocked: 'rgba(125, 125, 125, 0.62)',
  edge: 'rgba(20, 20, 20, 0.45)',
};
const DASH = '2 6';

/** One path's SVG pieces. */
interface PathNodes {
  readonly edge: SVGPolylineElement;
  readonly clear: SVGPolylineElement;
  readonly blocked: SVGPolylineElement;
  readonly tag: SVGTextElement;
}

/**
 * The aim lines (P6, P6b): per path, dotted from the gun to where the
 * shot would stop, then gray on to the crosshair if something is in the way;
 * lobbed weapons draw their arc. With more than one path each is tagged with
 * its trigger's button. Pad and mouse (Brendan, P6b). An SVG under the
 * crosshair (built first), redrawn every frame; plain strokes, no CSS filters
 * or opacity (Safari stale paint on moving overlays).
 */
export class AimLine {
  private readonly svg: SVGSVGElement;
  private readonly paths: PathNodes[] = [];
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
    this.label = this.text();
    this.svg.append(this.label);
    parent.append(this.svg);
    this.update(undefined);
  }

  /** Draws `shape`, or hides the lines (menus). */
  update(shape: AimLineShape | undefined): void {
    this.svg.style.display = shape === undefined ? 'none' : 'block';
    if (shape === undefined) {
      return;
    }
    const tagged = shape.paths.length > 1;
    shape.paths.forEach((path, index) => {
      const clipped = {
        ...path,
        clear: clipToCircle(path.clear, shape.to, shape.stopRadius),
        blocked: clipToCircle(path.blocked, shape.to, shape.stopRadius),
      };
      this.drawPath(this.nodes(index), clipped, tagged);
    });
    for (let index = shape.paths.length; index < this.paths.length; index++) {
      this.drawPath(this.nodes(index), undefined, false);
    }
    this.label.textContent = shape.rangeLabel ?? '';
    this.label.setAttribute('x', String(shape.to.x + 20));
    this.label.setAttribute('y', String(shape.to.y - 14));
  }

  dispose(): void {
    this.svg.remove();
  }

  private drawPath(nodes: PathNodes, path: AimPath | undefined, tagged: boolean): void {
    setPoints(nodes.edge, path?.clear ?? []);
    setPoints(nodes.clear, path?.clear ?? []);
    setPoints(nodes.blocked, path?.blocked ?? []);
    const at = path === undefined ? undefined : middleOf(path.clear);
    nodes.tag.textContent = tagged && at !== undefined ? (path?.tag ?? '') : '';
    if (at !== undefined) {
      nodes.tag.setAttribute('x', String(at.x + 8));
      nodes.tag.setAttribute('y', String(at.y - 8));
    }
  }

  /** The SVG pieces for path `index`, made on first use (inserted below the range label). */
  private nodes(index: number): PathNodes {
    const existing = this.paths[index];
    if (existing !== undefined) {
      return existing;
    }
    const nodes = {
      edge: this.line(STROKE.edge, 3.5),
      clear: this.line(STROKE.clear, 1.5),
      blocked: this.line(STROKE.blocked, 1.5),
      tag: this.text(),
    };
    for (const node of [nodes.edge, nodes.clear, nodes.blocked, nodes.tag]) {
      this.svg.insertBefore(node, this.label);
    }
    this.paths.push(nodes);
    return nodes;
  }

  private line(stroke: string, width: number): SVGPolylineElement {
    const line = document.createElementNS(SVG_NS, 'polyline');
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', stroke);
    line.setAttribute('stroke-width', String(width));
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-dasharray', DASH);
    return line;
  }

  private text(): SVGTextElement {
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('fill', STROKE.clear);
    text.setAttribute('stroke', STROKE.edge);
    text.setAttribute('stroke-width', '3');
    text.setAttribute('paint-order', 'stroke');
    text.style.font = 'bold 12px ui-monospace, Menlo, monospace';
    return text;
  }
}

function setPoints(line: SVGPolylineElement, points: readonly ScreenXY[]): void {
  line.setAttribute('points', points.map((point) => `${point.x},${point.y}`).join(' '));
}

/** The middle of a polyline: an arc's top, a straight line's halfway point. */
function middleOf(points: readonly ScreenXY[]): ScreenXY | undefined {
  const [first, second] = points;
  if (points.length === 2 && first !== undefined && second !== undefined) {
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
  }
  return points[Math.floor(points.length / 2)];
}
