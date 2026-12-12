import type { EntityId } from '../sim/core/Entity';
import type { VehicleProjector } from './AiStateLabels';

/** Marker size on screen (px): fixed, so it reads at any distance. */
const SIZE = 46;
const COLOR = '#ff4d3a';

/**
 * Swarm launcher paint (walker spike): red corner brackets over each tank the
 * player's launcher has painted, shown while the trigger is held. HTML over
 * the canvas, read from the sim each frame (`WeaponMount.painter`), never
 * written. A first, plain version; the indicators pass may restyle it.
 */
export class PaintMarkers {
  private readonly layer: HTMLDivElement;
  private readonly markers = new Map<EntityId, HTMLDivElement>();

  constructor(parent: HTMLElement) {
    this.layer = document.createElement('div');
    Object.assign(this.layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
    parent.append(this.layer);
  }

  update(painted: readonly EntityId[], project: VehicleProjector): void {
    const shown = new Set<EntityId>();
    for (const id of painted) {
      const at = project(id);
      if (at === undefined) {
        continue;
      }
      shown.add(id);
      this.markerFor(id).style.transform = `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`;
    }
    for (const [id, marker] of this.markers) {
      if (!shown.has(id)) {
        marker.remove();
        this.markers.delete(id);
      }
    }
  }

  dispose(): void {
    this.layer.remove();
  }

  private markerFor(id: EntityId): HTMLDivElement {
    const existing = this.markers.get(id);
    if (existing !== undefined) {
      return existing;
    }
    const marker = document.createElement('div');
    Object.assign(marker.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${SIZE}px`,
      height: `${SIZE}px`,
    });
    marker.append(bracketsSvg());
    this.layer.append(marker);
    this.markers.set(id, marker);
    return marker;
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Corner bracket arm length (px). */
const ARM = 12;

/**
 * Four corner brackets as one SVG, the glow a wider, faint copy of the same
 * lines drawn underneath. Not a CSS `filter`: Safari leaves stale paint behind
 * filtered elements that move every frame (Brendan: a trail of boxes as the
 * screen scrolled; M4-5d).
 */
function bracketsSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(SIZE));
  svg.setAttribute('height', String(SIZE));
  svg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
  svg.style.overflow = 'visible';
  const inset = 1;
  const far = SIZE - inset;
  const path = [
    `M ${inset} ${inset + ARM} V ${inset} H ${inset + ARM}`,
    `M ${far - ARM} ${inset} H ${far} V ${inset + ARM}`,
    `M ${inset} ${far - ARM} V ${far} H ${inset + ARM}`,
    `M ${far - ARM} ${far} H ${far} V ${far - ARM}`,
  ].join(' ');
  for (const [width, opacity] of [
    [6, 0.3],
    [2, 1],
  ] as const) {
    const lines = document.createElementNS(SVG_NS, 'path');
    lines.setAttribute('d', path);
    lines.setAttribute('fill', 'none');
    lines.setAttribute('stroke', COLOR);
    lines.setAttribute('stroke-width', String(width));
    lines.setAttribute('stroke-opacity', String(opacity));
    svg.append(lines);
  }
  return svg;
}
