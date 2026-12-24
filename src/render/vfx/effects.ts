// Visual effects as data (M6 plan D1–D2). Sizes are for the game camera, about 30 px per u.
// the render-side twin of CLAUDE.md
// rule 8. Each burst effect is plain numbers; `Vfx` builds pooled Babylon
// particle systems from them. Tuning an effect means editing a value here.

import type { WeaponDef } from '../../sim/combat/WeaponDef';
import type { DeathDegree } from '../views/wreck/deathDegree';

/** RGBA, 0..1. */
export type Rgba = readonly [number, number, number, number];

/** Which generated texture a particle uses (`particleTextures.ts`). */
export type ParticleTexture = 'soft' | 'smoke' | 'spark';

/** A one-shot spray of particles from a point (an impact, a flash). */
export interface BurstEffectDef {
  readonly texture: ParticleTexture;
  /** Particles per burst. */
  readonly count: number;
  /** Seconds each particle lives (random between). */
  readonly lifetime: readonly [number, number];
  /** Starting size in u (random between). */
  readonly size: readonly [number, number];
  /** Size at the end of its life, × the starting size (smoke grows, sparks shrink). */
  readonly growth: number;
  /** Launch speed in u/s (random between). */
  readonly speed: readonly [number, number];
  /** How far the spray leans out of the surface (0) or up (1); see `sprayCone`. */
  readonly lift: number;
  /** Half-width of the spray, as a fraction of its direction (0 = a jet, 1 = ±45°). */
  readonly spread: number;
  /** Vertical acceleration, u/s² (negative falls). */
  readonly gravity: number;
  /** Color at birth and at death (alpha 0 at death fades it out). */
  readonly color: { readonly start: Rgba; readonly end: Rgba };
  /**
   * Fraction of its life a particle keeps its start color before fading
   * (default 0: fades from birth). Smoke needs it: fading from birth, a puff
   * is invisible by the time it has grown, and reads as a dot.
   */
  readonly fadeFrom?: number;
  /**
   * Speed over a particle's life, × its launch speed, as [life 0 … 1, factor]
   * stops (drag: a flame's fuel slows and bunches up). Omitted: no drag.
   */
  readonly speedCurve?: readonly (readonly [number, number])[];
  /**
   * Color over life as [life 0 … 1, color] stops; replaces `color` and
   * `fadeFrom` when given (a flame lights a little way out, then darkens).
   */
  readonly colors?: readonly (readonly [number, Rgba])[];
  /** `add` glows (sparks, flashes); `alpha` is ordinary see-through (dust, smoke). */
  readonly blend: 'add' | 'alpha';
  /** Sparks stretch along their motion; everything else is a round billboard. */
  readonly stretched: boolean;
}

export type EffectName =
  | 'muzzleCannon'
  | 'muzzleMg'
  | 'muzzleSmoke'
  | 'fireball'
  | 'blastSparks'
  | 'debris'
  | 'flash'
  | 'sparks'
  | 'sparksSmall'
  | 'dust'
  | 'dustSmall'
  | 'chips'
  | 'woodDust'
  | 'splinters'
  | 'missileBlast'
  | 'missileSparks'
  | 'missileSmoke'
  | 'smokeBurst'
  | 'missileExhaust'
  | 'muzzleSlug'
  | 'flashSlug'
  | 'sparksSlug'
  | 'muzzlePlasma'
  | 'flashPlasma'
  | 'sparksPlasma'
  | 'flameJet'
  | 'flameBody'
  | 'flameSmoke'
  | 'flameEmbers'
  | 'laserBurn'
  | 'laserCharge'
  | 'damageSmoke'
  | 'damageSmokeHeavy'
  | 'damageSparks'
  | 'damageEmbers';

/**
 * A smoke screen's one color, for every puff at every age (P49): only its
 * opacity changes. When a particle dies, Babylon moves the newest one into its
 * place in the draw order. With puffs of different grays, that visibly changed
 * which was on top: the flicker Brendan saw as a screen thinned. Layers of the
 * same color look the same in any order.
 */
export const SCREEN_GRAY = [0.65, 0.65, 0.64] as const;

export const EFFECTS: Readonly<Record<EffectName, BurstEffectDef>> = {
  // A missile going off (walker spike): a punchy ball of fire, about the splash's size.
  missileBlast: {
    texture: 'soft',
    count: 14,
    lifetime: [0.16, 0.34],
    size: [0.85, 1.3],
    growth: 1.8,
    speed: [5, 11],
    // Bursts outward, then stops (P49: an even drift read as a fire, not an explosion).
    speedCurve: [
      [0, 1],
      [0.35, 0.25],
      [1, 0.05],
    ],
    lift: 0.6,
    spread: 1,
    gravity: 0,
    color: { start: [1, 0.6, 0.18, 0.9], end: [0.5, 0.1, 0.02, 0] },
    blend: 'add',
    stretched: false,
    fadeFrom: 0.2,
  },
  // Hot sparks out of a missile blast.
  missileSparks: {
    texture: 'spark',
    count: 24,
    lifetime: [0.2, 0.45],
    size: [0.11, 0.2],
    growth: 0.4,
    speed: [7, 15],
    lift: 0.5,
    spread: 1,
    gravity: -9,
    color: { start: [1, 0.85, 0.5, 1], end: [1, 0.35, 0.05, 0] },
    blend: 'add',
    stretched: true,
  },
  // A smoke screen's air burst (walker spike; Brendan): a soft gray pop overhead,
  // under a second; the screen's own puffs carry on from it.
  smokeBurst: {
    texture: 'smoke',
    count: 50,
    lifetime: [1, 1.5],
    size: [1.3, 1.9],
    growth: 2.2,
    speed: [4, 8],
    speedCurve: [
      [0, 1],
      [0.35, 0.2],
      [1, 0.05],
    ],
    lift: 0,
    spread: 1,
    // Falls as it spreads: the burst rolls down over the tank.
    gravity: -1.6,
    color: { start: [...SCREEN_GRAY, 0.72], end: [...SCREEN_GRAY, 0] },
    fadeFrom: 0.35,
    blend: 'alpha',
    stretched: false,
  },
  // A wisp of gray smoke left where a missile went off, under a second.
  missileSmoke: {
    texture: 'smoke',
    count: 5,
    lifetime: [0.6, 0.95],
    size: [0.6, 0.9],
    growth: 2.2,
    speed: [0.6, 1.8],
    lift: 0.8,
    spread: 1,
    gravity: 0.4,
    color: { start: [0.32, 0.3, 0.28, 0.35], end: [0.5, 0.49, 0.47, 0] },
    // Unseen until the fire is nearly out: smoke draws over fire, so from the
    // start it was a dark hole in the middle of the blast (P49).
    colors: [
      [0, [0.32, 0.3, 0.28, 0]],
      [0.22, [0.32, 0.3, 0.28, 0]],
      [0.42, [0.36, 0.34, 0.32, 0.35]],
      [1, [0.5, 0.49, 0.47, 0]],
    ],
    blend: 'alpha',
    stretched: false,
  },
  // A missile leaving its tube (walker spike): a short backblast of flame out of the pod.
  missileExhaust: {
    texture: 'soft',
    count: 5,
    lifetime: [0.08, 0.16],
    size: [0.2, 0.32],
    growth: 1.6,
    speed: [2, 4],
    lift: 0.1,
    spread: 0.5,
    gravity: 0,
    color: { start: [1, 0.7, 0.3, 0.9], end: [1, 0.3, 0.05, 0] },
    blend: 'add',
    stretched: false,
  },
  // A destroyed tank (M6-3): a ball of fire that swells and darkens to red as it rises.
  fireball: {
    texture: 'soft',
    count: 12,
    lifetime: [0.3, 0.6],
    size: [0.9, 1.5],
    growth: 2,
    speed: [1, 3.5],
    lift: 0.8,
    spread: 1,
    gravity: 1.5,
    color: { start: [0.85, 0.45, 0.12, 0.85], end: [0.45, 0.08, 0.02, 0] },
    blend: 'add',
    stretched: false,
    fadeFrom: 0.2,
  },
  // Hot sparks thrown out of the blast in every direction.
  blastSparks: {
    texture: 'spark',
    count: 34,
    lifetime: [0.3, 0.7],
    size: [0.14, 0.24],
    growth: 0.4,
    speed: [5, 12],
    lift: 0.5,
    spread: 1,
    gravity: -9,
    color: { start: [1, 0.85, 0.5, 1], end: [1, 0.35, 0.05, 0] },
    blend: 'add',
    stretched: true,
  },
  // Dark bits of tank flung out and falling.
  debris: {
    texture: 'soft',
    count: 14,
    lifetime: [0.6, 1.1],
    size: [0.12, 0.2],
    growth: 1,
    speed: [3, 7],
    lift: 0.7,
    spread: 1,
    gravity: -14,
    color: { start: [0.12, 0.11, 0.1, 1], end: [0.12, 0.11, 0.1, 0] },
    blend: 'alpha',
    stretched: false,
    fadeFrom: 0.7,
  },
  // Cannon muzzle flash (M6-2a): a short, hot tongue of fire thrown forward out of the brake.
  muzzleCannon: {
    texture: 'soft',
    count: 7,
    lifetime: [0.05, 0.09],
    size: [0.45, 0.8],
    growth: 1.5,
    speed: [3, 8],
    lift: 0.05,
    spread: 0.3,
    gravity: 0,
    color: { start: [1, 0.85, 0.5, 1], end: [1, 0.4, 0.1, 0] },
    blend: 'add',
    stretched: false,
  },
  // MG muzzle flash: a small, quick spark of fire per round.
  muzzleMg: {
    texture: 'soft',
    count: 2,
    lifetime: [0.03, 0.05],
    size: [0.22, 0.32],
    growth: 1.3,
    speed: [2, 5],
    lift: 0.05,
    spread: 0.25,
    gravity: 0,
    color: { start: [1, 0.85, 0.55, 1], end: [1, 0.5, 0.15, 0] },
    blend: 'add',
    stretched: false,
  },
  // The cannon's breath of smoke after the flash, drifting forward and up.
  muzzleSmoke: {
    texture: 'smoke',
    count: 5,
    lifetime: [0.4, 0.7],
    size: [0.3, 0.5],
    growth: 2,
    speed: [0.8, 2.2],
    lift: 0.25,
    spread: 0.5,
    gravity: 0.4,
    color: { start: [0.75, 0.74, 0.7, 0.45], end: [0.6, 0.6, 0.58, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
  },
  // A hot white-yellow pop where a shell lands: the core of every shell impact.
  flash: {
    texture: 'soft',
    count: 1,
    lifetime: [0.07, 0.07],
    size: [1.3, 1.3],
    growth: 1.4,
    speed: [0, 0],
    lift: 0,
    spread: 0,
    gravity: 0,
    color: { start: [1, 0.92, 0.7, 1], end: [1, 0.55, 0.2, 0] },
    blend: 'add',
    stretched: false,
  },
  // Shell on armor: a fan of bright sparks thrown off the plate, falling.
  sparks: {
    texture: 'spark',
    count: 22,
    lifetime: [0.15, 0.35],
    size: [0.14, 0.22],
    growth: 0.4,
    speed: [4, 9],
    lift: 0.35,
    spread: 0.9,
    gravity: -9,
    color: { start: [1, 0.9, 0.6, 1], end: [1, 0.45, 0.1, 0] },
    blend: 'add',
    stretched: true,
  },
  // MG round on armor: a few small sparks.
  sparksSmall: {
    texture: 'spark',
    count: 6,
    lifetime: [0.08, 0.2],
    size: [0.1, 0.14],
    growth: 0.4,
    speed: [3, 6],
    lift: 0.3,
    spread: 0.9,
    gravity: -9,
    color: { start: [1, 0.85, 0.55, 1], end: [1, 0.4, 0.1, 0] },
    blend: 'add',
    stretched: true,
  },
  // A laser charging (walker spike): a red glow gathering at the emitter, drawn
  // each frame it charges, bigger as the charge fills (`scale`).
  laserCharge: {
    texture: 'soft',
    count: 1,
    lifetime: [0.05, 0.08],
    size: [0.2, 0.26],
    growth: 0.6,
    speed: [0, 0.1],
    lift: 0,
    spread: 1,
    gravity: 0,
    color: { start: [1, 0.25, 0.12, 0.9], end: [1, 0.1, 0.05, 0] },
    blend: 'add',
    stretched: false,
  },
  // Where a laser touches (walker spike): a hot red-orange glow and a few sparks
  // every tick it stays there.
  laserBurn: {
    texture: 'spark',
    count: 2,
    lifetime: [0.08, 0.18],
    size: [0.08, 0.12],
    growth: 0.4,
    speed: [2, 5],
    lift: 0.4,
    spread: 0.9,
    gravity: -6,
    color: { start: [1, 0.55, 0.35, 1], end: [1, 0.15, 0.05, 0] },
    blend: 'add',
    stretched: true,
  },
  // Gauss muzzle (walker spike): a quick white-blue crack of light, a little wider than the MG's.
  muzzleSlug: {
    texture: 'soft',
    count: 4,
    lifetime: [0.04, 0.07],
    size: [0.35, 0.55],
    growth: 1.6,
    speed: [3, 7],
    lift: 0.05,
    spread: 0.2,
    gravity: 0,
    color: { start: [0.85, 0.97, 1, 1], end: [0.25, 0.55, 1, 0] },
    blend: 'add',
    stretched: false,
  },
  // A slug striking anything: a small white-blue pop.
  flashSlug: {
    texture: 'soft',
    count: 1,
    lifetime: [0.06, 0.06],
    size: [0.8, 0.8],
    growth: 1.4,
    speed: [0, 0],
    lift: 0,
    spread: 0,
    gravity: 0,
    color: { start: [0.85, 0.97, 1, 1], end: [0.3, 0.6, 1, 0] },
    blend: 'add',
    stretched: false,
  },
  // A slug on armor: fast blue-white sparks, cooling to deep blue.
  sparksSlug: {
    texture: 'spark',
    count: 14,
    lifetime: [0.12, 0.28],
    size: [0.12, 0.18],
    growth: 0.4,
    speed: [5, 11],
    lift: 0.3,
    spread: 0.9,
    gravity: -9,
    color: { start: [0.8, 0.95, 1, 1], end: [0.2, 0.45, 1, 0] },
    blend: 'add',
    stretched: true,
  },
  // Plasma caster muzzle (walker spike, Brendan: green): a soft green puff of light.
  muzzlePlasma: {
    texture: 'soft',
    count: 5,
    lifetime: [0.06, 0.1],
    size: [0.4, 0.6],
    growth: 1.8,
    speed: [2, 5],
    lift: 0.05,
    spread: 0.35,
    gravity: 0,
    color: { start: [0.75, 1, 0.75, 1], end: [0.15, 0.9, 0.3, 0] },
    blend: 'add',
    stretched: false,
  },
  // A plasma bolt bursting on anything: a green-white pop, bigger than a slug's.
  flashPlasma: {
    texture: 'soft',
    count: 2,
    lifetime: [0.1, 0.14],
    size: [1.1, 1.3],
    growth: 1.6,
    speed: [0, 0.5],
    lift: 0,
    spread: 0,
    gravity: 0,
    color: { start: [0.85, 1, 0.85, 1], end: [0.2, 1, 0.35, 0] },
    blend: 'add',
    stretched: false,
  },
  // Plasma spatter: slow green droplets of light thrown off the impact, falling.
  sparksPlasma: {
    texture: 'spark',
    count: 12,
    lifetime: [0.18, 0.35],
    size: [0.1, 0.16],
    growth: 0.5,
    speed: [3, 7],
    lift: 0.5,
    spread: 1.2,
    gravity: -8,
    color: { start: [0.7, 1, 0.7, 1], end: [0.1, 0.8, 0.25, 0] },
    blend: 'add',
    stretched: true,
  },
  // The flamethrower (walker spike), after a real one (Brendan): a coherent rod
  // of burning fuel out of the nozzle (`flameJet`), lighting a little way out
  // and swelling into rolling fire that slows, bunches up and rises toward the
  // 6 u range (`flameBody`), black smoke boiling off its end (`flameSmoke`),
  // and a few burning droplets thrown on (`flameEmbers`). Speed curves put
  // the bulk of the fire at the sim's range; spreads stay inside its 25° cone.
  flameJet: {
    texture: 'soft',
    count: 4,
    lifetime: [0.12, 0.16],
    size: [0.12, 0.16],
    growth: 2.5,
    speed: [30, 34],
    lift: 0.02,
    spread: 0.03,
    gravity: 0,
    color: { start: [1, 0.9, 0.6, 1], end: [1, 0.45, 0.1, 0] },
    colors: [
      [0, [1, 0.95, 0.75, 0.85]],
      [0.5, [1, 0.72, 0.3, 1]],
      [1, [1, 0.45, 0.1, 0]],
    ],
    speedCurve: [
      [0, 1],
      [1, 0.7],
    ],
    blend: 'add',
    stretched: false,
  },
  flameBody: {
    texture: 'soft',
    count: 6,
    lifetime: [0.32, 0.42],
    size: [0.18, 0.26],
    growth: 7,
    speed: [36, 42],
    lift: 0.02,
    spread: 0.15,
    gravity: 4,
    color: { start: [1, 0.8, 0.4, 1], end: [0.5, 0.1, 0.03, 0] },
    // Unlit for the first stretch (fuel in flight), then bright, then dark red as it burns out.
    colors: [
      [0, [1, 0.85, 0.5, 0]],
      [0.12, [1, 0.8, 0.4, 1]],
      [0.55, [1, 0.45, 0.1, 0.9]],
      [1, [0.5, 0.1, 0.03, 0]],
    ],
    speedCurve: [
      [0, 1],
      [0.4, 0.35],
      [1, 0.08],
    ],
    blend: 'add',
    stretched: false,
  },
  flameSmoke: {
    texture: 'smoke',
    count: 2,
    lifetime: [0.7, 1],
    size: [0.3, 0.4],
    growth: 6,
    speed: [20, 26],
    lift: 0.05,
    spread: 0.15,
    gravity: 2.5,
    color: { start: [0.1, 0.08, 0.07, 0.55], end: [0.25, 0.24, 0.22, 0] },
    // Hidden inside the fire at first, then rolling off the top of it.
    colors: [
      [0, [0.1, 0.08, 0.07, 0]],
      [0.35, [0.1, 0.08, 0.07, 0]],
      [0.55, [0.12, 0.1, 0.09, 0.55]],
      [1, [0.25, 0.24, 0.22, 0]],
    ],
    speedCurve: [
      [0, 1],
      [0.35, 0.2],
      [1, 0],
    ],
    blend: 'alpha',
    stretched: false,
  },
  flameEmbers: {
    texture: 'spark',
    count: 1,
    lifetime: [0.3, 0.5],
    size: [0.06, 0.1],
    growth: 0.5,
    speed: [22, 30],
    lift: 0.1,
    spread: 0.2,
    gravity: -4,
    color: { start: [1, 0.75, 0.3, 1], end: [0.9, 0.3, 0.05, 0] },
    speedCurve: [
      [0, 1],
      [1, 0.3],
    ],
    blend: 'add',
    stretched: true,
  },
  // A damaged tank (P5; billowing from the vents, P6e; higher and longer, P6f):
  // one puff at a time on a steady beat, in a narrow cone, so they join into
  // one plume (P6g); each starts small just above the grille, pops up, slows
  // (drag) but keeps rising on its lift while it swells about seven times, and
  // lingers up to 2.8 s, so the column reads (the one exception to plan D19's
  // 1.5 s, Brendan). Darker mid-gray (P6f).
  damageSmoke: {
    texture: 'smoke',
    count: 1,
    lifetime: [2.1, 2.8],
    size: [0.2, 0.26],
    growth: 6,
    speed: [1, 1.4],
    lift: 1,
    spread: 0.3,
    gravity: 0.8,
    speedCurve: [
      [0, 1],
      [0.3, 0.35],
      [1, 0.3],
    ],
    color: { start: [0.27, 0.26, 0.25, 0.55], end: [0.4, 0.39, 0.38, 0] },
    blend: 'alpha',
    stretched: false,
    fadeFrom: 0.5,
  },
  // A badly damaged tank (P6c, below a quarter): the same billow, thick and black, bigger and denser.
  damageSmokeHeavy: {
    texture: 'smoke',
    count: 2,
    lifetime: [2.3, 3],
    size: [0.24, 0.32],
    growth: 5.5,
    speed: [1.2, 1.7],
    lift: 1,
    spread: 0.35,
    gravity: 0.9,
    speedCurve: [
      [0, 1],
      [0.3, 0.35],
      [1, 0.3],
    ],
    color: { start: [0.06, 0.06, 0.06, 0.8], end: [0.16, 0.15, 0.15, 0] },
    // Black where it leaves the engine, thin once it has spread: solid all the way up,
    // it hid a tank behind it (P62; a scout kept 17% of its contrast).
    colors: [
      [0, [0.06, 0.06, 0.06, 0.8]],
      [0.12, [0.07, 0.07, 0.07, 0.7]],
      [0.35, [0.1, 0.1, 0.1, 0.3]],
      [1, [0.16, 0.15, 0.15, 0]],
    ],
    blend: 'alpha',
    stretched: false,
  },
  // A badly damaged tank shorting out (P6d): small sparks like an impact's, but
  // more of them and living long enough to see (Brendan: visible, not big).
  damageSparks: {
    texture: 'spark',
    count: 9,
    lifetime: [0.25, 0.5],
    size: [0.06, 0.1],
    growth: 0.3,
    speed: [1.8, 4.5],
    lift: 0.6,
    spread: 1,
    gravity: -7,
    color: { start: [1, 0.92, 0.65, 1], end: [1, 0.45, 0.1, 0] },
    blend: 'add',
    stretched: true,
  },
  // A badly damaged tank smoldering (P5): a few small embers drifting up off the deck.
  damageEmbers: {
    texture: 'spark',
    count: 1,
    lifetime: [0.5, 0.9],
    size: [0.04, 0.07],
    growth: 0.3,
    speed: [0.4, 1.1],
    lift: 1,
    spread: 0.6,
    gravity: -1.5,
    color: { start: [1, 0.62, 0.22, 1], end: [0.85, 0.22, 0.04, 0] },
    blend: 'add',
    stretched: false,
  },
  // Shell on stone (walls, pillars): a gray puff that swells and settles.
  dust: {
    texture: 'smoke',
    count: 9,
    lifetime: [0.5, 0.9],
    size: [0.45, 0.75],
    growth: 2.2,
    speed: [0.6, 1.8],
    lift: 0.5,
    spread: 1,
    gravity: 0.3,
    color: { start: [0.58, 0.56, 0.5, 0.55], end: [0.5, 0.48, 0.44, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
  },
  // MG round on stone or wood: a small puff.
  dustSmall: {
    texture: 'smoke',
    count: 3,
    lifetime: [0.3, 0.5],
    size: [0.22, 0.34],
    growth: 1.8,
    speed: [0.4, 1.2],
    lift: 0.5,
    spread: 1,
    gravity: 0.2,
    color: { start: [0.58, 0.56, 0.5, 0.5], end: [0.5, 0.48, 0.44, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
  },
  // Dark grit thrown out of a stone impact, falling fast.
  chips: {
    texture: 'soft',
    count: 7,
    lifetime: [0.25, 0.45],
    size: [0.1, 0.15],
    growth: 1,
    speed: [3, 6],
    lift: 0.45,
    spread: 1,
    gravity: -14,
    color: { start: [0.25, 0.24, 0.22, 1], end: [0.25, 0.24, 0.22, 0] },
    blend: 'alpha',
    stretched: false,
  },
  // Shell on a crate: brown dust.
  woodDust: {
    texture: 'smoke',
    count: 8,
    lifetime: [0.45, 0.8],
    size: [0.42, 0.7],
    growth: 2,
    speed: [0.6, 1.6],
    lift: 0.5,
    spread: 1,
    gravity: 0.2,
    color: { start: [0.55, 0.42, 0.26, 0.55], end: [0.5, 0.4, 0.28, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
  },
  // Splinters out of a crate.
  splinters: {
    texture: 'soft',
    count: 6,
    lifetime: [0.3, 0.5],
    size: [0.11, 0.16],
    growth: 1,
    speed: [3, 5.5],
    lift: 0.5,
    spread: 1,
    gravity: -12,
    color: { start: [0.62, 0.46, 0.26, 1], end: [0.62, 0.46, 0.26, 0] },
    blend: 'alpha',
    stretched: false,
  },
};

/** What a shot hit, for choosing its impact effect. */
export type ImpactSurface = 'metal' | 'stone' | 'wood';

/** The projectile's look: a cannon shell, an MG tracer or a missile (`ProjectileImpact.look`). */
export type ImpactLook = WeaponDef['projectile']['look'];

const IMPACTS: Readonly<
  Record<ImpactSurface, Readonly<Record<ImpactLook, readonly EffectName[]>>>
> = {
  metal: {
    shell: ['flash', 'sparks'],
    tracer: ['sparksSmall'],
    missile: ['sparks'],
    grenade: [],
    slug: ['flashSlug', 'sparksSlug'],
    rail: ['flashSlug', 'sparksSlug'],
    // A cone weapon has no impacts (it fires no projectile); fuel lands, it never hits.
    flame: [],
    fuel: [],
    laser: [],
    plasma: ['flashPlasma', 'sparksPlasma'],
    // A mine is laid, never fired at anything; its blast is `Explosion`.
    mine: [],
    smoke: [],
    sentry: [],
    barricade: [],
    // An EMP never hits for damage; its burst is `EmpBurst`.
    emp: [],
  },
  stone: {
    shell: ['flash', 'dust', 'chips'],
    tracer: ['dustSmall'],
    missile: ['dust', 'chips'],
    grenade: [],
    slug: ['flashSlug', 'sparksSlug', 'dustSmall'],
    rail: ['flashSlug', 'sparksSlug', 'dustSmall'],
    flame: [],
    fuel: [],
    laser: [],
    plasma: ['flashPlasma', 'sparksPlasma', 'dustSmall'],
    mine: [],
    smoke: [],
    sentry: [],
    barricade: [],
    // An EMP never hits for damage; its burst is `EmpBurst`.
    emp: [],
  },
  wood: {
    shell: ['flash', 'woodDust', 'splinters'],
    tracer: ['dustSmall'],
    missile: ['woodDust', 'splinters'],
    // Grenades bounce and roll; they never "impact" (their blast is the effect).
    grenade: [],
    // Passing through a crate (it stays standing): a pop and a little dust.
    slug: ['flashSlug', 'dustSmall'],
    rail: ['flashSlug', 'dustSmall'],
    flame: [],
    fuel: [],
    laser: [],
    // Breaks the crate: the crate's own break effects do the rest.
    plasma: ['flashPlasma', 'sparksPlasma'],
    mine: [],
    smoke: [],
    sentry: [],
    barricade: [],
    // An EMP never hits for damage; its burst is `EmpBurst`.
    emp: [],
  },
};

/** The effects a shot fires on impact (M6-1a, plan D13): sparks on tanks, dust on cover and walls. */
export function impactEffects(surface: ImpactSurface, look: ImpactLook): readonly EffectName[] {
  return IMPACTS[surface][look];
}

/**
 * A cannon shell's smoke trail (M6-2a, Brendan: "like Halo and the
 * prototype"): puffs left every `spacing` u along the shell's path that stay
 * where they were left, swell and fade, so the trail dissipates behind it.
 */
export interface TrailDef {
  readonly spacing: number;
  readonly lifetime: readonly [number, number];
  readonly size: readonly [number, number];
  readonly growth: number;
  /** Slow drift of each puff, u/s. */
  readonly drift: readonly [number, number];
  /** Upward pull, u/s² (smoke rises). */
  readonly rise: number;
  readonly color: { readonly start: Rgba; readonly end: Rgba };
  /** Fraction of its life a puff stays at full color before fading (see `BurstEffectDef.fadeFrom`). */
  readonly fadeFrom: number;
}

/**
 * A missile's trail (walker spike, Brendan): a rocket motor's exhaust, so
 * thick, gray and billowing, lasting well behind the salvo; nothing like the
 * cannon's near-white wisp. It lightens a little as it thins, as real smoke does.
 */
export const MISSILE_TRAIL: TrailDef = {
  spacing: 0.2,
  lifetime: [1.2, 1.8],
  size: [0.4, 0.55],
  growth: 3,
  drift: [0.1, 0.4],
  rise: 0.4,
  // 0.16 read too dark, 0.34 read "not right": it matched the floor (0.32), so it looked
  // like murky see-through patches. 0.58 then a touch darker (Brendan): stands off the
  // floor and stays clearly grayer, thicker and more solid than the cannon's near-white wisp.
  color: { start: [0.5, 0.49, 0.47, 0.65], end: [0.58, 0.57, 0.55, 0] },
  fadeFrom: 0.4,
};

/**
 * A cannon shell's trail: a faint near-white wisp (Brendan: a shell burns no
 * propellant in flight), thin and quickly gone. Scaled per gun
 * (`visualScale`), so the heavy cannon's is a little bigger.
 */
export const SHELL_TRAIL: TrailDef = {
  // Puffs closer than their size, so they join into a line (0.3 apart at 0.18 looked dotted).
  spacing: 0.12,
  lifetime: [0.35, 0.55],
  size: [0.24, 0.32],
  growth: 1.8,
  drift: [0.02, 0.12],
  rise: 0.1,
  color: { start: [0.97, 0.97, 0.95, 0.25], end: [0.9, 0.9, 0.88, 0] },
  fadeFrom: 0.2,
};

/** How far back (u) each barrel look kicks when it fires, and how long it takes to return (s). */
export const RECOIL: Readonly<
  Record<WeaponDef['barrel']['look'], { readonly kick: number; readonly returnTime: number }>
> = {
  'tube-brake': { kick: 0.3, returnTime: 0.28 },
  'thin-tube': { kick: 0.04, returnTime: 0.06 },
  none: { kick: 0, returnTime: 0.06 },
};

/** A missile's splash radius (u): its blast is drawn at full size; others in proportion. */
const BLAST_REFERENCE_RADIUS = 1.5;

/** How big a splash blast is drawn (and how hard it shakes), from its radius: the autocannon's is a small pop. */
export function blastScale(radius: number): number {
  return radius / BLAST_REFERENCE_RADIUS;
}

/** A weapon's own scale for its effects (`WeaponDef.visualScale`; 1 when unset). */
export function visualScaleOf(weapon: WeaponDef): number {
  return weapon.visualScale ?? 1;
}

/**
 * Which case a weapon throws, if any. Only a gun loaded shell by shell keeps
 * its case until the reload; an automatic cannon ejects as it fires.
 */
export function casingOf(weapon: WeaponDef): CasingKind | undefined {
  switch (weapon.projectile.look) {
    case 'tracer':
      return 'mg';
    case 'shell':
      return weapon.limiters.some((limiter) => limiter.kind === 'magazine')
        ? 'autocannon'
        : 'cannon';
    default:
      return undefined; // rockets, grenades, slugs, flames, energy and deployables leave none
  }
}

/**
 * How much bigger than its kind's a weapon's spent case is (P15, Brendan:
 * the heavy cannon's looked unrealistically large at its full visual scale):
 * a quarter of the gun's extra size, so a heavy gun's case is only a little
 * bigger.
 */
export function casingScaleOf(weapon: WeaponDef): number {
  return 1 + (visualScaleOf(weapon) - 1) * CASING_SCALE_SHARE;
}
const CASING_SCALE_SHARE = 0.25;

/** `weapon`'s barrel recoil: its look's, scaled (a heavy gun kicks further and returns slower). */
export function gunRecoil(weapon: WeaponDef): {
  readonly kick: number;
  readonly returnTime: number;
} {
  const scale = visualScaleOf(weapon);
  const { kick, returnTime } = RECOIL[weapon.barrel.look];
  return { kick: kick * scale, returnTime: returnTime * scale };
}

/**
 * How hard a shot rocks the tank's hull away from where the gun points
 * (rad/s added to the hull's pitch and roll springs), per barrel look, × the
 * weapon's visual scale squared, so the heavy cannon rocks clearly (~2°) and
 * the light one barely (~1°). MGs don't rock it.
 */
export const HULL_KICK: Readonly<Record<WeaponDef['barrel']['look'], number>> = {
  'tube-brake': 0.7,
  'thin-tube': 0,
  none: 0,
};

/** The cannon's muzzle-flash light: warm, brief, lighting the ground and nearby tanks. */
export const MUZZLE_LIGHT = {
  color: [1, 0.7, 0.35],
  intensity: 2.2,
  range: 7,
  duration: 0.08,
} as const;

/** A gauss shot's muzzle light (walker spike): the same flash, magnetic blue. */
export const SLUG_LIGHT = { color: [0.45, 0.75, 1], intensity: 2 } as const;

/** A plasma bolt leaving the caster: a green flash of light (walker spike). */
export const PLASMA_LIGHT = { color: [0.35, 1, 0.45], intensity: 2.2 } as const;

/** The light a charging laser throws on the floor (P57): its peak, and how long it lingers as the beam fires. */
export const LASER_CHARGE_LIGHT = { intensity: 0.7, linger: 0.18 } as const;

/** A laser's red light where it touches, kept alive while it fires (walker spike). */
export const LASER_LIGHT = { color: [1, 0.25, 0.15], intensity: 1.4 } as const;

/**
 * Laser beam look (walker spike, `LaserBeams`; Brendan: red, full power from
 * the moment it fires): a thin hot core in a wider additive red glow. Widths
 * in u; colors are emissive. Both fade along the beam with its strength
 * (`beamIntensity`). `holdSeconds`: how long after its last tick a beam stays
 * drawn (a little over one tick, so it doesn't flicker between ticks).
 */
export const LASER_BEAM = {
  core: { width: 0.045, color: [1, 0.85, 0.75] },
  glow: { width: 0.16, color: [1, 0.2, 0.08], opacity: 0.8 },
  /** Rings along the beam's length, so the fade has stops to follow. */
  segments: 16,
  holdSeconds: 0.035,
} as const;

/**
 * A gauss slug's trail (walker spike, Brendan: "a new kind of trail… kind of
 * like in Halo"): not smoke but a faint flat ribbon of light laid along the
 * slug's exact path: the wake it leaves. Each piece stays where it was laid
 * and over `fade` s (after `hold`) dims, narrows to `endWidth` × and cools
 * from cyan to a deeper blue. Additive, so it glows over anything.
 */
/** A trail of light (`SlugTrails`): the gauss slug's wake, and the railgun's beam. */
export interface LightTrailDef {
  /** u, at `visualScale` 1. */
  readonly width: number;
  /** Fraction of `width` it narrows to by the end of the fade. */
  readonly endWidth: number;
  /** Seconds at full brightness and width before fading. */
  readonly hold: number;
  readonly fade: number;
  readonly color: {
    readonly start: readonly [number, number, number];
    readonly end: readonly [number, number, number];
  };
  /** Brightness at birth (additive: 1 is full). */
  readonly opacity: number;
  /** Pieces alive at once. */
  readonly capacity: number;
  /** A moving trail is laid in pieces about this long (u), each aged by when the slug passed it, so it fades smoothly. */
  readonly pieceLength: number;
}

export const SLUG_TRAIL: LightTrailDef = {
  /** u, at `visualScale` 1 (0.24 read as a thick laser; the bright moving part is the slug's own streak). */
  width: 0.06,
  /** Fraction of `width` it narrows to by the end of the fade. */
  endWidth: 0.5,
  hold: 0,
  fade: 0.35,
  color: { start: [0.55, 0.85, 1], end: [0.15, 0.4, 1] },
  /** Brightness at birth (additive: 1 is full): a faint wake, so the slug itself stands out. */
  opacity: 0.45,
  /** Trail pieces alive at once (a 60 u shot is ~240 pieces; they live 0.35 s). */
  capacity: 1024,
  pieceLength: 0.25,
};

/**
 * The railgun's beam (walker spike): a thicker, brighter ribbon from the
 * muzzle to where the shot stopped, laid at once, holding a moment, then
 * fading and thinning over ~0.4 s (Brendan: thicker than the gauss wake).
 */
export const RAIL_BEAM: LightTrailDef = {
  // 0.18, then 0.12, were too thick (Brendan); a little wider than the gauss wake.
  width: 0.09,
  endWidth: 0.4,
  hold: 0.06,
  fade: 0.4,
  color: { start: [0.85, 0.97, 1], end: [0.2, 0.45, 1] },
  opacity: 1,
  capacity: 16,
  // Unused: a beam is laid whole, all one age.
  pieceLength: 0.25,
};

/** A railgun shot's muzzle light: the gauss gun's blue, brighter. */
export const RAIL_LIGHT = { intensity: 4.5 } as const;

/**
 * The cone the flame effects are tuned for (the flamethrower's). Other cone
 * weapons stretch them: speed by their reach, spread by their width.
 */
export const FLAME_SHAPE = { range: 6, angle: (25 * Math.PI) / 180 } as const;

/**
 * How a flame burst is stretched from `FLAME_SHAPE` for a weapon whose flame
 * gets `reach` u (cut short by cover) in a cone `angle` wide.
 */
export function flameStretch(reach: number, angle: number): { speed: number; spread: number } {
  return {
    speed: reach / FLAME_SHAPE.range,
    spread: Math.tan(angle / 2) / Math.tan(FLAME_SHAPE.angle / 2),
  };
}

/** A `Scatter` effect: emitted at many spots a frame by one system of `capacity` particles. */
export interface ScatterEffectDef extends BurstEffectDef {
  readonly capacity: number;
}

export type ScatterName =
  | 'fuelStream'
  | 'groundFire'
  | 'groundSmoke'
  | 'tankFire'
  | 'soldierFire'
  | 'soldierSmoke'
  | 'laserMotes'
  | 'smokeScreen';

/**
 * The flame projector (walker spike). `fuelStream`: short-lived glowing blobs
 * dropped at every droplet in the air each frame, so the arc reads as one
 * burning rope of fuel. `groundFire` / `groundSmoke`: the napalm patches,
 * tongues of flame rising all over each patch and a lazy dark smoke above.
 * `count` is per spot per frame.
 */
export const SCATTERED: Readonly<Record<ScatterName, ScatterEffectDef>> = {
  // Globs at each droplet and one between each pair (`streamSpots`; Brendan:
  // the first look, thinner, globs closer together).
  fuelStream: {
    texture: 'soft',
    count: 2,
    lifetime: [0.1, 0.18],
    size: [0.12, 0.18],
    growth: 1.6,
    speed: [0.2, 0.6],
    lift: 1,
    spread: 1,
    gravity: 0.5,
    color: { start: [1, 0.85, 0.45, 1], end: [0.8, 0.2, 0.05, 0] },
    colors: [
      [0, [1, 0.9, 0.55, 0.95]],
      [0.4, [1, 0.6, 0.2, 0.85]],
      [1, [0.7, 0.15, 0.03, 0]],
    ],
    blend: 'add',
    stretched: false,
    // Two projectors' streams: ~55 droplets × 2 spots × 2 a frame × ~11 frames.
    capacity: 5000,
  },
  // Sparks drawn into a charging laser (P57): each leaves a short red tail, its
  // places one frame after another (`chargeMotes`).
  laserMotes: {
    texture: 'soft',
    count: 1,
    lifetime: [0.07, 0.11],
    size: [0.09, 0.13],
    growth: 0.3,
    speed: [0, 0.05],
    lift: 0,
    spread: 1,
    gravity: 0,
    color: { start: [1, 0.45, 0.3, 1], end: [1, 0.1, 0.05, 0] },
    blend: 'add',
    stretched: false,
    // Four lasers at once: 26 sparks × ~7 frames each.
    capacity: 800,
  },
  groundFire: {
    texture: 'soft',
    count: 1,
    lifetime: [0.35, 0.65],
    size: [0.35, 0.6],
    growth: 0.45,
    speed: [0.4, 1.1],
    lift: 1,
    spread: 0.5,
    gravity: 2.2,
    color: { start: [1, 0.7, 0.25, 1], end: [0.8, 0.2, 0.05, 0] },
    colors: [
      [0, [1, 0.75, 0.3, 0.9]],
      [0.5, [1, 0.45, 0.1, 0.7]],
      [1, [0.5, 0.1, 0.02, 0]],
    ],
    blend: 'add',
    stretched: false,
    // 80 patches × 60 frames × 0.65 s.
    capacity: 3200,
  },
  // Tall flames all over a burning tank (P49; `TANK_FIRE`): the napalm's fire, climbing higher.
  tankFire: {
    texture: 'soft',
    count: 1,
    lifetime: [0.3, 0.6],
    size: [0.4, 0.65],
    growth: 0.35,
    speed: [0.8, 2],
    lift: 1,
    spread: 0.35,
    gravity: 3,
    color: { start: [1, 0.7, 0.25, 1], end: [0.8, 0.2, 0.05, 0] },
    colors: [
      [0, [1, 0.75, 0.3, 0.9]],
      [0.5, [1, 0.45, 0.1, 0.75]],
      [1, [0.5, 0.1, 0.02, 0]],
    ],
    blend: 'add',
    stretched: false,
    // Eight tanks, up to 3 spots × 60 frames × 0.6 s.
    capacity: 900,
  },
  // The same fire at a man's size, licking off his body (Infantry 11; `SOLDIER_FIRE`).
  soldierFire: {
    texture: 'soft',
    count: 1,
    lifetime: [0.2, 0.42],
    size: [0.15, 0.27],
    growth: 0.3,
    speed: [0.3, 0.9],
    lift: 1,
    spread: 0.3,
    gravity: 2,
    color: { start: [1, 0.7, 0.25, 1], end: [0.8, 0.2, 0.05, 0] },
    colors: [
      [0, [1, 0.75, 0.3, 0.9]],
      [0.5, [1, 0.45, 0.1, 0.75]],
      [1, [0.5, 0.1, 0.02, 0]],
    ],
    blend: 'add',
    stretched: false,
    // Twenty men × 3 flames × 60 frames × 0.4 s.
    capacity: 1500,
  },
  soldierSmoke: {
    texture: 'smoke',
    count: 1,
    lifetime: [0.9, 1.5],
    size: [0.2, 0.32],
    growth: 2.6,
    speed: [0.3, 0.6],
    lift: 1,
    spread: 0.3,
    gravity: 0.9,
    color: { start: [0.12, 0.1, 0.09, 0.4], end: [0.2, 0.18, 0.17, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
    capacity: 400,
  },
  groundSmoke: {
    texture: 'smoke',
    count: 1,
    lifetime: [1.2, 1.8],
    size: [0.4, 0.6],
    growth: 3,
    speed: [0.2, 0.5],
    lift: 1,
    spread: 0.4,
    gravity: 1,
    color: { start: [0.12, 0.1, 0.09, 0.45], end: [0.2, 0.18, 0.17, 0] },
    fadeFrom: 0.3,
    blend: 'alpha',
    stretched: false,
    capacity: 1600,
  },
  // A smoke screen (walker spike; `SmokeScreens` places them): the same kind of
  // smoke as shell trails and wreck columns (Brendan): full from birth, held,
  // then fading; many smaller overlapping puffs, so it reads as one cloud.
  smokeScreen: {
    texture: 'smoke',
    count: 1,
    lifetime: [2.2, 3],
    size: [1.5, 2],
    growth: 2.1,
    speed: [0.15, 0.45],
    lift: 0.5,
    spread: 1,
    gravity: 0.05,
    // Brendan: lighter than the first 0.46 gray; thicker (0.5, then 0.68 alpha, still see-through).
    color: { start: [...SCREEN_GRAY, 0.8], end: [...SCREEN_GRAY, 0] },
    // A quick fade-in, so a new puff never pops in on its own.
    colors: [
      [0, [...SCREEN_GRAY, 0]],
      [0.08, [...SCREEN_GRAY, 0.8]],
      [0.4, [...SCREEN_GRAY, 0.8]],
      [1, [...SCREEN_GRAY, 0]],
    ],
    blend: 'alpha',
    stretched: false,
    // Six screens × 150 a second × 3 s.
    capacity: 2800,
  },
};

/** The orange glow on the floor under each napalm patch (`FireGlows`). */
export const FIRE_GLOW = {
  capacity: 160,
  color: [1, 0.45, 0.12] as const,
  opacity: 0.8,
  /** × the patch's diameter: the glow spills a little past the fire. */
  sizeScale: 1.5,
  height: 0.015,
};

/** A napalm patch's smoke: this × its strength is its chance of a puff each frame. */
export const GROUND_SMOKE_CHANCE = 0.15;

/**
 * A tank on fire (P49, Brendan: it was hard to tell): flames over the whole
 * vehicle, a hull that glows like an ember, firelight on the floor around it,
 * and dark smoke. Damage alone gives only smoke and sparks.
 */
export const TANK_FIRE = {
  /** Places flames start each frame, anywhere within this share of the hull's half length and width. */
  spots: 2,
  reach: 0.8,
  /** Heights (u) they start between: the deck and the turret's roof. */
  heights: [0.45, 1],
  smokeChance: 0.12,
  /** The floor glow's radius, × the hull's length, and how strong it is (0 … 1). */
  glow: 0.65,
  glowStrength: 0.4,
  /** The hull's ember glow: added color, how far it flickers, and seconds to come and go. */
  ember: { color: [0.5, 0.13, 0.01], flicker: 0.3, fade: 0.2 },
  /** It dies down over its last seconds instead of going out at once (P68, Brendan). */
  dieDown: 1.5,
} as const;

/** What a flamethrower throws each tick it fires. */
export const FLAME_BURSTS: readonly EffectName[] = [
  'flameJet',
  'flameBody',
  'flameSmoke',
  'flameEmbers',
];

/** A flamethrower's nozzle light while it fires: a dim, warm glow, refreshed each tick. */
export const FLAME_LIGHT = { intensity: 1.2 } as const;

/** Screen shake (M6-1b, plan D6): trauma decays over ~0.5 s; full trauma nudges the camera 0.6 u. */
export const SHAKE = { decayPerSecond: 2, maxOffset: 0.6, frequency: 9 } as const;

/**
 * Vehicles ramming each other (GDD §8, P62). Impulses are mass × u/s: below
 * `from` (a nudge, or tanks rubbing past each other) nothing shows; at `full`
 * the sparks and the shake are at their biggest.
 */
export const CLASH = { from: 12, full: 130, height: 0.5, scale: [0.6, 1.2] } as const;

/** How hard a ram is, 0 … 1; 0: not worth showing. */
export function clashStrength(impulse: number): number {
  return Math.min(1, Math.max(0, (impulse - CLASH.from) / (CLASH.full - CLASH.from)));
}

/** Trauma per event (GDD §8: cannon fire small, player hit medium, nearby kill medium). */
export const SHAKE_TRAUMA = {
  playerCannon: 0.4,
  /** Per round from a gun drawn bigger than a light MG (the heavy MG): a slight, steady judder. */
  playerHeavyMg: 0.1,
  playerHit: 0.45,
  nearbyKill: 0.5,
  /** A kill counts as "nearby" within this distance (u) of the player. */
  nearbyRadius: 12,
  /** A ram you are in, at full force (`CLASH`); less for a weaker one. */
  clash: 0.4,
  /** A missile going off within `nearbyRadius` (walker spike): a light thump each, so a salvo rumbles. */
  missileBlast: 0.18,
  /** Each gauss shot (walker spike): a short, sharp crack. */
  playerSlug: 0.25,
  /** Each railgun shot: a strong kick. */
  playerRail: 0.6,
} as const;

/** A tank that takes damage glows white-hot for this long (M6-1b, plan D8). */
export const HIT_FLASH = { duration: 0.12, strength: 0.85 } as const;

/** A missile blast's flash of light (walker spike): brighter than a muzzle flash, briefer than a tank's. */
export const MISSILE_BLAST_LIGHT = { intensity: 4, duration: 0.2 } as const;

/** The bursts a destroyed tank sets off at once (M6-3, plan D12). */
// No impact `flash` here: on top of the fireball it blew the center out to white; the light gives the pop.
export const EXPLOSION_BURSTS: readonly EffectName[] = ['fireball', 'blastSparks', 'debris'];

/** The explosion's light: much brighter and longer than a muzzle flash. */
export const EXPLOSION_LIGHT = { intensity: 5, duration: 0.35 } as const;

/** How big a tank's explosion is for each degree of death. */
export interface ExplosionSize {
  /** × the bursts' particle size, and how far they fly. */
  readonly scale: number;
  readonly speed: number;
  /** × `EXPLOSION_LIGHT.intensity`. */
  readonly light: number;
  /** A column of smoke going up (the wreck smokes on its own anyway). */
  readonly column: boolean;
}

/**
 * Explosions by how hard the tank died (wrecks plan W3): knocked out, a
 * small burst inside; brewed up, the full explosion (M6-3); blown apart,
 * bigger, brighter, flying further.
 */
export const EXPLOSION_SIZES: Readonly<Record<DeathDegree, ExplosionSize>> = {
  knockedOut: { scale: 0.5, speed: 0.55, light: 0.35, column: false },
  brewedUp: { scale: 1, speed: 1, light: 1, column: true },
  blownApart: { scale: 1.4, speed: 1.4, light: 1.6, column: true },
};

/**
 * Smoke rising from a destroyed tank (M6-3): puffs emitted for `seconds` at
 * `rate` a second, rising and swelling. Kept thin so it never hides the fight
 * (plan D19).
 */
export interface SmokeColumnDef {
  readonly seconds: number;
  readonly rate: number;
  readonly lifetime: readonly [number, number];
  readonly size: readonly [number, number];
  readonly growth: number;
  /** Upward speed, u/s. */
  readonly rise: readonly [number, number];
  /** Sideways jitter of each puff's start (u). */
  readonly jitter: number;
  readonly color: { readonly start: Rgba; readonly end: Rgba };
  readonly fadeFrom: number;
}

export const SMOKE_COLUMN: SmokeColumnDef = {
  seconds: 2,
  rate: 14,
  lifetime: [1.2, 1.8],
  size: [0.75, 1.0],
  growth: 2.6,
  rise: [1.2, 2.2],
  jitter: 0.5,
  // 0.62 hid a scout driving through it (P62).
  color: { start: [0.18, 0.17, 0.16, 0.42], end: [0.35, 0.34, 0.32, 0] },
  fadeFrom: 0.1,
};

/** A burn mark left on the floor where a tank died (M6-3): it fades out over `fadeSeconds`. */
/** Burn marks where tanks blew up: they stay (P11), the oldest of `max` reused for the next. */
export const SCORCH = {
  radius: 1.6,
  opacity: 0.55,
  fadeSeconds: Number.POSITIVE_INFINITY,
  max: 32,
} as const;

/** How one kind of casing looks and leaves the gun (M6-2b, plan D11). Speeds in u/s. */
export interface CasingKindDef {
  /** Size, enlarged from real life so it reads from the game camera. */
  readonly length: number;
  readonly diameter: number;
  /** Thrown sideways (positive = the gun's right, negative = left), back and up; random between. */
  readonly side: readonly [number, number];
  readonly back: readonly [number, number];
  readonly up: readonly [number, number];
  /** Tumble while flying, rad/s. */
  readonly spin: number;
  /** Casings of this kind kept; the oldest is reused. */
  readonly pool: number;
  /** Floor bounces before it settles (Brendan: MG 2, cannon 3). */
  readonly bounces: number;
  /** Seconds after the shot before it's thrown out (the cannon's comes out during the reload). */
  readonly delay: number;
  readonly color: readonly [number, number, number];
}

export type CasingKind = 'mg' | 'cannon' | 'autocannon';

/** A soldier's brass, × his gun's: rifle and carried machine gun rounds are smaller than a tank's. */
export const SOLDIER_CASING_SCALE = 0.7;

export const CASINGS = {
  // Brendan: 0.16 × 0.055 looked huge beside tanks and soldiers. Still about
  // twice true size, or brass would vanish from the overhead camera.
  mg: {
    length: 0.075,
    diameter: 0.026,
    // Out of the coax's own side: it sits left of the cannon (Brendan).
    side: [-3, -1.8],
    back: [-0.4, 0.4],
    up: [1.8, 2.8],
    spin: 18,
    // They stay (P11): a long fight's worth before the oldest go.
    pool: 600,
    bounces: 2,
    delay: 0,
    color: [0.85, 0.66, 0.28],
  } satisfies CasingKindDef,
  // Brendan: 0.42 × 0.13 too big as well.
  cannon: {
    length: 0.28,
    diameter: 0.085,
    side: [-0.5, 0.5],
    back: [1.4, 2.2],
    up: [2.2, 3.2],
    spin: 9,
    pool: 60,
    bounces: 3,
    delay: 0.3,
    color: [0.78, 0.6, 0.26],
  } satisfies CasingKindDef,
  /**
   * An automatic cannon's (P49): thrown clear sideways as each round fires,
   * so cases come out at the gun's own rate, and enough for two magazines.
   */
  autocannon: {
    length: 0.2,
    diameter: 0.06,
    side: [1.6, 2.6],
    back: [-0.2, 0.6],
    up: [2, 3],
    spin: 14,
    pool: 160,
    bounces: 2,
    delay: 0,
    color: [0.78, 0.6, 0.26],
  } satisfies CasingKindDef,
  /** Shared flight; each kind sets its own bounce count. */
  physics: { gravity: 12, restitution: 0.45, friction: 0.6 },
  /** Spin kept on each bounce, so the tumbling slows before it settles. */
  spinKept: 0.55,
  /** Seconds to ease from its last tumble into lying flat (no snap). */
  settle: 0.2,
  /**
   * Seconds solid (flight included), then seconds fading. They lie for good
   * (P11, Brendan): only reuse, oldest first, takes one away.
   */
  lie: Number.POSITIVE_INFINITY,
  fade: 1.5,
} as const;

/** One kind of piece a broken crate throws: how many, size ranges (u), and how hard it is thrown out and up (u/s). */
export interface ChunkDef {
  readonly count: number;
  /** A plain box (default), a plate bent across its length, or a lump (wrecks plan W4). */
  readonly shape?: 'box' | 'bent' | 'lump';
  readonly length: readonly [number, number];
  readonly width: readonly [number, number];
  readonly thickness: readonly [number, number];
  readonly out: readonly [number, number];
  readonly up: readonly [number, number];
}

const CRATE_PIECES: readonly ChunkDef[] = [
  // Boards from the crate's sides. Brendan (2026-12-13): small cubes looked like tiny crates.
  {
    count: 20,
    length: [0.5, 1.05],
    width: [0.12, 0.22],
    thickness: [0.04, 0.06],
    out: [1.2, 4],
    up: [2.5, 5],
  },
  // Broken ends and slats.
  {
    count: 26,
    length: [0.2, 0.45],
    width: [0.05, 0.12],
    thickness: [0.03, 0.045],
    out: [1.5, 5],
    up: [2.5, 6],
  },
  // Chips: light, so they fly farthest.
  {
    count: 34,
    length: [0.07, 0.17],
    width: [0.025, 0.06],
    thickness: [0.02, 0.03],
    out: [2, 7],
    up: [2, 6.5],
  },
];

/** What something breaks into (`Debris`): its pieces, their tones, and how they fly and lie. */
export interface DebrisDef {
  readonly pieces: readonly ChunkDef[];
  /** Tumble, rad/s, at most 1.5× this. */
  readonly spin: number;
  /** Tones, picked at random per piece. */
  readonly colors: readonly (readonly [number, number, number])[];
  /** Pieces out at once; then the oldest are reused. */
  readonly pool: number;
  readonly physics: {
    readonly gravity: number;
    readonly restitution: number;
    readonly friction: number;
    readonly maxBounces: number;
  };
  /** Seconds to ease from tumbling into lying flat once it stops (like casings). */
  readonly settle: number;
  /** Seconds a piece lasts before it fades. */
  readonly lie: number;
  readonly fade: number;
}

/**
 * A broken crate (M6-4, plan D14): pieces that tumble, bounce, settle flat,
 * lie and fade. Not collidable. Brendan asked for more twice: 13 pieces, then
 * 26, now 80 (P37).
 */
export const CRATE_CHUNKS: DebrisDef = {
  pieces: CRATE_PIECES,
  spin: 10,
  /** Wood tones, picked at random per piece: the crate's color, a lighter fresh-cut one and a darker one. */
  colors: [
    [0.55, 0.4, 0.22],
    [0.68, 0.52, 0.31],
    [0.42, 0.3, 0.16],
  ],
  /** Fifteen crates' worth (the slice arena has 14); then the oldest pieces are reused. */
  pool: 1200,
  physics: { gravity: 12, restitution: 0.35, friction: 0.5, maxBounces: 2 },
  /** Seconds to ease from tumbling into lying flat once it stops (like casings). */
  settle: 0.2,
  /** Seconds a piece lasts before it fades: for good (P11, Brendan), until its place in the pool is needed. */
  lie: Number.POSITIVE_INFINITY,
  fade: 1.5,
};

/**
 * A wreck shot apart (wrecks plan W4): bent plates off its hull and turret,
 * heavy chunks, and small bits, all charred. Heavier than a crate's boards:
 * they fly less far, bounce less and spin slower. Thrown from the wreck's
 * own footprint (`Vfx.breakWreck`).
 */
const WRECK_PIECES: readonly ChunkDef[] = [
  // Plates: armor and skirts, the pieces that read as a tank; most bent.
  {
    count: 8,
    shape: 'bent',
    length: [0.45, 0.95],
    width: [0.25, 0.5],
    // Its whole height, fold and all; the plate itself is about a quarter of it.
    thickness: [0.18, 0.3],
    out: [1, 3],
    up: [2, 4.5],
  },
  {
    count: 4,
    length: [0.45, 0.95],
    width: [0.25, 0.5],
    thickness: [0.05, 0.08],
    out: [1, 3],
    up: [2, 4.5],
  },
  // Chunks: road wheels' hubs, the engine, bits of the turret ring.
  {
    count: 10,
    shape: 'lump',
    length: [0.2, 0.4],
    width: [0.15, 0.3],
    thickness: [0.12, 0.22],
    out: [0.8, 2.5],
    up: [1.5, 3.5],
  },
  // Bits: bolts, links, fragments; light, so they go farthest.
  {
    count: 26,
    shape: 'lump',
    length: [0.06, 0.16],
    width: [0.04, 0.1],
    thickness: [0.03, 0.06],
    out: [2, 6],
    up: [2, 6],
  },
];

export const WRECK_CHUNKS: DebrisDef = {
  pieces: WRECK_PIECES,
  spin: 7,
  /** Charred metal: soot black, burnt gray, rust, and a little scorched paint left. */
  colors: [
    [0.08, 0.075, 0.07],
    [0.16, 0.15, 0.14],
    [0.22, 0.13, 0.08],
    [0.27, 0.26, 0.2],
  ],
  /** All twelve wrecks' worth (`WRECKS.most`); then the oldest pieces are reused. */
  pool: 600,
  physics: { gravity: 14, restitution: 0.22, friction: 0.6, maxBounces: 1 },
  settle: 0.25,
  /** For good, like the crates' (P11). */
  lie: Number.POSITIVE_INFINITY,
  fade: 1.5,
};

/**
 * Concrete broken (concrete plan D4): chunks, slabs off its faces and grit,
 * gray, heavy (low, one bounce), lying for good like crates' boards (P11).
 */
const CONCRETE_PIECES: readonly ChunkDef[] = [
  // Chunks: the bulk of it.
  {
    count: 12,
    shape: 'lump',
    length: [0.22, 0.45],
    width: [0.18, 0.38],
    thickness: [0.15, 0.3],
    out: [0.6, 2],
    up: [1, 3],
  },
  // Slabs off its faces.
  {
    count: 8,
    length: [0.3, 0.6],
    width: [0.2, 0.4],
    thickness: [0.07, 0.13],
    out: [0.8, 2.5],
    up: [1.5, 3.5],
  },
  // Grit: thrown furthest.
  {
    count: 22,
    shape: 'lump',
    length: [0.05, 0.12],
    width: [0.04, 0.1],
    thickness: [0.04, 0.08],
    out: [1.5, 5],
    up: [2, 5],
  },
];

export const CONCRETE_CHUNKS: DebrisDef = {
  pieces: CONCRETE_PIECES,
  spin: 6,
  /** Weathered and fresh-broken grays. */
  colors: [
    [0.6, 0.59, 0.56],
    [0.52, 0.51, 0.49],
    [0.72, 0.71, 0.67],
    [0.44, 0.43, 0.41],
  ],
  /** About twenty pieces' worth; then the oldest are reused. */
  pool: 900,
  physics: { gravity: 14, restitution: 0.18, friction: 0.7, maxBounces: 1 },
  settle: 0.25,
  lie: Number.POSITIVE_INFINITY,
  fade: 1.5,
};

/**
 * The bang of a wreck shot apart (W4): smaller than a death, no column (it
 * has burnt already), with a scorch.
 */
export const WRECK_SHOT_APART: ExplosionSize = {
  scale: 0.6,
  speed: 0.8,
  light: 0.45,
  column: false,
};

/** Tread marks (M6-4, plan D14): faint dark prints left every `spacing` u under each track. */
export const TREAD_MARKS = {
  spacing: 0.45,
  /** Print size (u): about a track's width, a little longer than the spacing so they join. */
  width: 0.32,
  length: 0.5,
  opacity: 0.32,
  hold: 3,
  fade: 4,
  /** Prints alive at once; the oldest are reused. */
  capacity: 1200,
} as const;

/** A soldier on fire (Infantry 11): flames from his own limbs, following him down, then out, leaving him charred. */
export const SOLDIER_FIRE = {
  /** Flames started each frame, each somewhere on his body. */
  flames: 2.4,
  smokeChance: 0.16,
  /** The light on the floor: radius (u) and strength. */
  glow: { radius: 0.5, strength: 0.35 },
  /** Dead, he burns fully this long (s), then dies down over this long. */
  holds: 2.2,
  diesDown: 2.2,
  /** How dark his uniform ends up (× its color), and after how long (s). */
  charred: 0.2,
  charring: 1.8,
  ember: [0.35, 0.1, 0.01],
} as const;
