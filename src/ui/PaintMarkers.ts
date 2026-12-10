import type { EntityId } from '../sim/core/Entity';
import type { VehicleProjector } from './AiStateLabels';

/** Marker size on screen (px): fixed, so it reads at any distance. */
const SIZE = 46;
const COLOUR = '#ff4d3a';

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
    // Four corner brackets.
    for (const [vertical, horizontal] of [
      ['top', 'left'],
      ['top', 'right'],
      ['bottom', 'left'],
      ['bottom', 'right'],
    ] as const) {
      const corner = document.createElement('div');
      Object.assign(corner.style, {
        position: 'absolute',
        [vertical]: '0',
        [horizontal]: '0',
        width: '12px',
        height: '12px',
        [`border-${vertical}`]: `2px solid ${COLOUR}`,
        [`border-${horizontal}`]: `2px solid ${COLOUR}`,
        filter: `drop-shadow(0 0 3px ${COLOUR})`,
      });
      marker.append(corner);
    }
    this.layer.append(marker);
    this.markers.set(id, marker);
    return marker;
  }
}
