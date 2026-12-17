import { Vec2 } from '../../sim/core/Vec2';
import type { ScatterSpot } from './Scatter';

/**
 * The laser gathering power as it charges (P57; P62, Brendan: not a spiral but
 * a random build-up). `count` sparks appear at random moments, in random
 * places within `radius` u of the emitter, and are pulled straight in, each at
 * its own pace. Those that have arrived jitter in a knot (`knot` u) that thickens
 * until the beam fires. `trip`: how much of the gathering one spark's way in takes.
 */
export const CHARGE_MOTES = {
  count: 26,
  radius: [0.3, 0.95],
  trip: [0.2, 0.5],
  /**
   * Every spark is in by this much of the charge (P72, Brendan: the beam cut
   * them short). What's left shows the full knot, and lets their trails fade.
   */
  gatheredBy: 0.75,
  /** How far up or down (u) from the emitter they start. */
  rise: 0.35,
  knot: 0.1,
} as const;

/**
 * Where the sparks are at `progress` (0 … 1) of a charge at `muzzle`. `seed`
 * (a whole number) keeps each spark on its own path from frame to frame; a new
 * one each charge, so no two look alike.
 */
export function chargeMotes(
  muzzle: Vec2,
  height: number,
  progress: number,
  seed: number,
): ScatterSpot[] {
  const { count, radius, trip, gatheredBy, rise, knot } = CHARGE_MOTES;
  const gathering = progress / gatheredBy;
  const spots: ScatterSpot[] = [];
  for (let i = 0; i < count; i++) {
    const random = (salt: number): number => noise(seed, i, salt);
    const takes = between(trip, random(0));
    const leaves = (1 - takes) * random(1);
    const way = (gathering - leaves) / takes;
    if (way <= 0) {
      continue;
    }
    // Slow to leave and fast to arrive, as if pulled in; then it stays in the knot.
    const out = way < 1 ? 1 - way * way : 0;
    const away = Vec2.fromHeading(2 * Math.PI * random(2));
    spots.push({
      position: muzzle.add(away.scale(between(radius, random(3)) * out)),
      height: height + (random(4) * 2 - 1) * rise * out,
      radius: out === 0 ? knot : 0,
      chance: 1,
    });
  }
  return spots;
}

function between([low, high]: readonly [number, number], share: number): number {
  return low + (high - low) * share;
}

/** The same scattered-looking number (0 … 1) every time for the same spark. */
function noise(seed: number, spark: number, salt: number): number {
  const wave = Math.sin(seed * 12.9898 + spark * 78.233 + salt * 37.719) * 43758.5453;
  return wave - Math.floor(wave);
}
