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
}

/**
 * Where to put burning fuel along each flame projector's stream (walker spike;
 * Brendan: a stream of burning fuel, not a train of globs): every `spacing` u
 * along the line from each droplet to the next one its tank fired (ids rise
 * with firing order), so the gaps fill in. Droplets further apart than
 * `maxGap` (a pause in firing) aren't joined. Pure, so it is unit-tested.
 */
export function streamSpots(
  droplets: readonly DrawnDroplet[],
  spacing: number,
  maxGap: number,
): ScatterSpot[] {
  const ordered = [...droplets].sort((a, b) => a.owner - b.owner || a.id - b.id);
  const spots: ScatterSpot[] = [];
  ordered.forEach((droplet, i) => {
    spots.push(spotAt(droplet.position, droplet.height));
    const next = ordered[i + 1];
    if (next === undefined || next.owner !== droplet.owner) {
      return;
    }
    const gap = droplet.position.distanceTo(next.position);
    if (gap > maxGap || gap <= spacing) {
      return;
    }
    const steps = Math.floor(gap / spacing);
    for (let k = 1; k < steps; k++) {
      const t = (k * spacing) / gap;
      const at = droplet.position.add(next.position.sub(droplet.position).scale(t));
      spots.push(spotAt(at, droplet.height + (next.height - droplet.height) * t));
    }
  });
  return spots;
}

function spotAt(position: Vec2, height: number): ScatterSpot {
  return { position, height, radius: 0, chance: 1 };
}
