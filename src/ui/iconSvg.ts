import { ICON_BOX, weaponIcon, type IconPart } from './weaponIcons';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The icons' stroke width (px, before scaling) and their dark edge's extra. */
const STROKE = 0.9;
const EDGE = 1.6;

/**
 * A weapon's icon (`weaponIcons`, P17) as SVG: every dark edge first, then
 * the cream shapes, so the parts read as one silhouette (as the reticle's).
 * In the icon's own units around (0, 0); place it with `transform`.
 */
export function iconGroup(name: string, color: string, edge: string): SVGGElement {
  const parts = weaponIcon(name);
  const group = document.createElementNS(SVG_NS, 'g');
  group.append(...parts.map((part) => element(part, edge, STROKE + EDGE, true)));
  group.append(...parts.map((part) => element(part, color, STROKE, false)));
  return group;
}

/** A weapon's icon as its own small inline SVG, `scale` px per icon unit (the HUD rows). */
export function iconSvg(name: string, scale: number, color: string, edge: string): SVGSVGElement {
  const margin = 1;
  const width = (ICON_BOX.halfWidth + margin) * 2;
  const height = (ICON_BOX.halfHeight + margin) * 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `${-width / 2} ${-height / 2} ${width} ${height}`);
  svg.setAttribute('width', String(width * scale));
  svg.setAttribute('height', String(height * scale));
  svg.append(iconGroup(name, color, edge));
  return svg;
}

function element(part: IconPart, paint: string, width: number, isEdge: boolean): SVGElement {
  if (part.kind === 'dot') {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(part.at.x));
    dot.setAttribute('cy', String(part.at.y));
    dot.setAttribute('r', String(part.radius + (isEdge ? EDGE / 2 : 0)));
    dot.setAttribute('fill', paint);
    return dot;
  }
  const path = document.createElementNS(SVG_NS, 'path');
  const points = part.kind === 'line' ? [part.from, part.to] : part.points;
  const closed = part.kind === 'shape' ? ' Z' : '';
  path.setAttribute(
    'd',
    points.map((point, i) => `${i === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ') + closed,
  );
  const filled = part.kind === 'shape' && part.filled;
  path.setAttribute('fill', filled ? paint : 'none');
  path.setAttribute('stroke', paint);
  path.setAttribute('stroke-width', String(width));
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-linecap', 'round');
  return path;
}
