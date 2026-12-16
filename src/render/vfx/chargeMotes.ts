import { Vec2 } from '../../sim/core/Vec2';
import type { ScatterSpot } from './Scatter';

/**
 * The laser drawing in power as it charges (P57): `count` sparks that start on
 * a ring `radius` u round the emitter and spiral into it, one after another,
 * the last arriving as the beam fires. `turn`: how far round (rad) each swings
 * on its way; `share`: how much of the charge one spark's trip takes.
 */
export const CHARGE_MOTES = { count: 9, radius: 0.75, turn: 2.2, share: 0.55 } as const;

/** Where the sparks are at `progress` (0 … 1) of a charge at `muzzle`. */
export function chargeMotes(muzzle: Vec2, height: number, progress: number): ScatterSpot[] {
  const { count, radius, turn, share } = CHARGE_MOTES;
  const spots: ScatterSpot[] = [];
  for (let i = 0; i < count; i++) {
    const leaves = ((1 - share) * i) / (count - 1);
    const trip = (progress - leaves) / share;
    if (trip <= 0 || trip > 1) {
      continue;
    }
    // Slow to leave and fast to arrive, as if pulled in.
    const distance = radius * (1 - trip * trip);
    // Spread round the ring out of order, so it doesn't look like a sweeping hand.
    const angle = ((i * 4) / count) * 2 * Math.PI + turn * trip;
    spots.push({
      position: muzzle.add(Vec2.fromHeading(angle).scale(distance)),
      height,
      radius: 0,
      chance: 1,
    });
  }
  return spots;
}
