import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import type { ScatterSpot } from './Scatter';

/** A flame projector's fuel droplet as drawn this frame. */
export interface DrawnDroplet {
  readonly id: EntityId;
  /** The projector's tank: in-between globs only go within its own stream. */
  readonly owner: EntityId;
  readonly position: Vec2;
  /** u above the floor, on its arc. */
  readonly height: number;
}

/**
 * Where to draw burning globs along each flame projector's stream (walker
 * spike): one at every droplet, as first built (Brendan preferred it to a
 * joined stream), plus `between` evenly spaced between each droplet and the
 * next its tank fired (ids rise with firing order), so the globs sit closer
 * together (Brendan). None between droplets more than `maxGap` u apart (a
 * pause or a fast sweep) or of different tanks. Pure, so it is unit-tested.
 */
export function streamSpots(
  droplets: readonly DrawnDroplet[],
  between: number,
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
    if (droplet.position.distanceTo(next.position) > maxGap) {
      return;
    }
    for (let k = 1; k <= between; k++) {
      const t = k / (between + 1);
      const at = droplet.position.add(next.position.sub(droplet.position).scale(t));
      spots.push(spotAt(at, droplet.height + (next.height - droplet.height) * t));
    }
  });
  return spots;
}

function spotAt(position: Vec2, height: number): ScatterSpot {
  return { position, height, radius: 0, chance: 1 };
}
