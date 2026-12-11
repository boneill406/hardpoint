import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import type { ScatterSpot } from './Scatter';

/** A flame projector's fuel droplet as drawn this frame. */
export interface DrawnDroplet {
  readonly id: EntityId;
  /** The projector's tank: droplets are joined only to their own stream. */
  readonly owner: EntityId;
  readonly position: Vec2;
  /** u above the floor, on its arc. */
  readonly height: number;
  /** 0 at the nozzle … 1 landing: how far along its arc. */
  readonly progress: number;
}

/** How the stream holds together (walker spike; Brendan's picks). */
export interface StreamShape {
  /** Fill every this many u between joined droplets. */
  readonly spacing: number;
  /** Droplets further apart than this aren't joined (sweeping pulls the stream apart). */
  readonly maxGap: number;
  /** A solid stream until this far along the arc... */
  readonly breakAt: number;
  /** ...loosening into separate drops by here. */
  readonly brokenBy: number;
  /** ± this much per droplet on where it breaks, so the stream doesn't end in a hard line. */
  readonly jitter: number;
}

/**
 * Where to put burning fuel along each flame projector's stream (walker spike;
 * Brendan: burning fuel sprayed, not a train of globs, and not glued together
 * when swept): tight from the nozzle, the line from each droplet to the next
 * its tank fired (ids rise with firing order) filled every `spacing` u; past
 * `breakAt` of the arc the joins shrink and stop, so it breaks into separate
 * drops falling to the ground; droplets pulled more than `maxGap` apart
 * (sweeping, a pause) are never joined. Pure, so it is unit-tested.
 */
export function streamSpots(droplets: readonly DrawnDroplet[], shape: StreamShape): ScatterSpot[] {
  const ordered = [...droplets].sort((a, b) => a.owner - b.owner || a.id - b.id);
  const spots: ScatterSpot[] = [];
  ordered.forEach((droplet, i) => {
    spots.push(spotAt(droplet.position, droplet.height));
    const next = ordered[i + 1];
    if (next === undefined || next.owner !== droplet.owner) {
      return;
    }
    const gap = droplet.position.distanceTo(next.position);
    const reach = shape.maxGap * cohesion(droplet, shape);
    if (gap > reach || gap <= shape.spacing) {
      return;
    }
    const steps = Math.floor(gap / shape.spacing);
    for (let k = 1; k < steps; k++) {
      const t = (k * shape.spacing) / gap;
      const at = droplet.position.add(next.position.sub(droplet.position).scale(t));
      spots.push(spotAt(at, droplet.height + (next.height - droplet.height) * t));
    }
  });
  return spots;
}

/** 1 while the stream is solid … 0 once this droplet has broken away. */
function cohesion(droplet: DrawnDroplet, shape: StreamShape): number {
  const offset = (wobble(droplet.id) - 0.5) * 2 * shape.jitter;
  const from = shape.breakAt + offset;
  const to = shape.brokenBy + offset;
  if (droplet.progress <= from) {
    return 1;
  }
  return Math.max(0, 1 - (droplet.progress - from) / (to - from));
}

/** A steady 0 … 1 per droplet (not per frame, so its break point doesn't flicker). */
function wobble(id: EntityId): number {
  const h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function spotAt(position: Vec2, height: number): ScatterSpot {
  return { position, height, radius: 0, chance: 1 };
}
