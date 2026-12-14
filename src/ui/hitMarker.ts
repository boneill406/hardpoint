/**
 * Hit feedback at the crosshair (P13, Brendan). Your own weapons' hits flash
 * a hitmarker (four short diagonal ticks round the center): cream for a hit,
 * larger and red for a kill. Your deployables' hits (sentry, mines, napalm)
 * flash the utility's dashes at the bottom instead: cream, red for a kill.
 * Times and sizes here; `Crosshair` draws them. Pure, tested.
 */

/** Whose hit it was: one of your weapons, or something your utility placed. */
export type HitSource = 'weapon' | 'deployable';

/** One flash in progress. */
export interface HitFlash {
  readonly source: HitSource;
  readonly kill: boolean;
  /** Seconds since it started. */
  readonly age: number;
}

/** How long each flash lasts (s); it holds, then fades over its second half. */
export const HIT_FLASH_SECONDS = { hit: 0.2, kill: 0.4 } as const;
/** The hitmarker's ticks: from `inner` to `outer` px from the center (a kill's are larger). */
export const HIT_MARKER_SIZE = {
  hit: { inner: 3, outer: 6.5 },
  kill: { inner: 3.5, outer: 9 },
} as const;
/** A kill's marker starts this much larger and settles over `POP_SECONDS`: a small pop. */
const POP = 0.3;
const POP_SECONDS = 0.08;

/**
 * A new hit, given the flash already showing (if any): a kill is never cut
 * short by a plain hit; anything else restarts. So flames, hitting every
 * tick, keep the marker lit while they last.
 */
export function startFlash(
  current: HitFlash | undefined,
  source: HitSource,
  kill: boolean,
): HitFlash {
  if (current !== undefined && current.kill && !kill && isShowing(current)) {
    return current;
  }
  return { source, kill, age: 0 };
}

/** The flash `seconds` later, or undefined once it's over. */
export function advanceFlash(flash: HitFlash | undefined, seconds: number): HitFlash | undefined {
  if (flash === undefined) {
    return undefined;
  }
  const next = { ...flash, age: flash.age + seconds };
  return isShowing(next) ? next : undefined;
}

/** How strongly the flash shows now (0…1): full, then fading over its second half. */
export function flashStrength(flash: HitFlash): number {
  const seconds = flash.kill ? HIT_FLASH_SECONDS.kill : HIT_FLASH_SECONDS.hit;
  const fadeFrom = seconds / 2;
  if (flash.age <= fadeFrom) {
    return 1;
  }
  return Math.max(0, 1 - (flash.age - fadeFrom) / (seconds - fadeFrom));
}

/**
 * The hitmarker's tick radii now, kept inside `room` px (the reticle's inner
 * edge, so the ticks never cross its shape).
 */
export function markerSize(flash: HitFlash, room: number): { inner: number; outer: number } {
  const base = flash.kill ? HIT_MARKER_SIZE.kill : HIT_MARKER_SIZE.hit;
  const pop = flash.kill ? 1 + POP * Math.max(0, 1 - flash.age / POP_SECONDS) : 1;
  const outer = base.outer * pop;
  const fit = outer > room ? Math.max(0.2, room / outer) : 1;
  return { inner: base.inner * pop * fit, outer: outer * fit };
}

function isShowing(flash: HitFlash): boolean {
  return flash.age < (flash.kill ? HIT_FLASH_SECONDS.kill : HIT_FLASH_SECONDS.hit);
}
