import { TANK_FIRE } from '../../vfx/effects';
import { burnStrength } from '../../vfx/tankFire';
import type { DeathDegree } from './deathDegree';

/**
 * How a wreck looks over its life (wrecks plan W2): it burns, then smokes
 * thick and black, then thin, and goes on smoking a little for as long as it
 * stands (the whole run, D1). Ages in seconds since it was left.
 */
export const WRECK_LOOK = {
  /**
   * Its fire by how hard it died (W3): seconds it burns (the last
   * `TANK_FIRE.dieDown` of them dying down) and how strongly. Knocked out, a
   * small fire inside; brewed up, the longest; blown apart, the fuel gone up at once.
   */
  fire: {
    knockedOut: { burns: 7, strength: 0.55 },
    brewedUp: { burns: 12, strength: 1 },
    blownApart: { burns: 9, strength: 0.85 },
  },
  /** Its hull's ember glow at full fire (0 … 1; a burning live tank's is 1). */
  embers: 0.15,
  /** Smoke from its engine, stage by stage: puffs a second, and thick (black) or not. */
  smoke: [
    { until: 25, perSecond: 11, heavy: true },
    { until: 70, perSecond: 5, heavy: false },
    { until: Number.POSITIVE_INFINITY, perSecond: 1.2, heavy: false },
  ],
  /** Burnt paint: every color is mostly this, keeping `keep` of its own. */
  char: { color: [0.075, 0.068, 0.062], keep: 0.1 },
  /** Heat-browned steel, in patches (`burntColor`). */
  heat: [0.2, 0.105, 0.055],
  /** Its tracks' color, plain (their tread pattern burnt off). */
  treads: 0.07,
  /** Where the turret was torn out: a scorched ring, the deck about it bulged up this far (u). */
  ring: { color: [0.018, 0.016, 0.015], bulge: 0.07 },
  /** Burnt out (`WreckBurntOut`): it sinks `depth` u into the floor over `seconds`, easing in. */
  sink: { seconds: 2.4, depth: 1.5 },
  /** Shot apart (W7): its pieces lie this long (s), then sink like a burnt-out wreck. */
  piecesLie: 20,
} as const;

/** How strongly it burns at `age` (0 … 1): its degree's strength, then dying down, then out. */
export function wreckFire(age: number, degree: DeathDegree = 'brewedUp'): number {
  const { burns, strength } = WRECK_LOOK.fire[degree];
  return age < 0 ? 0 : strength * burnStrength(burns - age);
}

export interface WreckSmoke {
  readonly perSecond: number;
  readonly heavy: boolean;
}

/** Its smoke at `age`: the stage it is in. */
export function wreckSmoke(age: number): WreckSmoke {
  const stages = WRECK_LOOK.smoke;
  const stage = stages.find(({ until }) => age < until) ?? stages[stages.length - 1];
  return stage === undefined
    ? { perSecond: 0, heavy: false }
    : { perSecond: stage.perSecond, heavy: stage.heavy };
}

/** How far (u) it has sunk `age` seconds after burning out: easing in, all the way by the end. */
export function wreckSink(age: number): number {
  const { seconds, depth } = WRECK_LOOK.sink;
  const t = Math.min(1, Math.max(0, age / seconds));
  return depth * t * t;
}

/** A burnt color: `rgb` (0 … 1 each) mostly charred, keeping a hint of its own. */
export function charred(rgb: readonly [number, number, number]): [number, number, number] {
  const { color, keep } = WRECK_LOOK.char;
  return [
    color[0] + (rgb[0] - color[0]) * keep,
    color[1] + (rgb[1] - color[1]) * keep,
    color[2] + (rgb[2] - color[2]) * keep,
  ];
}

/**
 * A wreck's own small differences, from the vehicle's id (render only, so
 * no sim `Rng`): -1 … 1 each, the same every time it is drawn.
 */
export function wreckJitter(vehicle: number, which: number): number {
  const x = Math.sin(vehicle * 12.9898 + which * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/** Seconds a fire takes to die down (re-exported for the tests' arithmetic). */
export const DIE_DOWN = TANK_FIRE.dieDown;
