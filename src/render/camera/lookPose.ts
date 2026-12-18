/** The player's view: the game's own overhead one, behind the tank, or from its turret. */
export type ViewMode = 'top' | 'chase' | 'first';

/** A camera placed relative to the turret and turned with the player's look. */
export interface LookRig {
  /** Ahead of the turret's pivot (u); negative is behind it. */
  readonly ahead: number;
  readonly height: number;
  /** Down from level (rad). */
  readonly pitch: number;
  /** Vertical field of view (rad). */
  readonly fov: number;
  /** Nothing nearer than this (u) is drawn; a soldier's own gun is closer than a tank's barrel. */
  readonly near?: number;
  /** Looking out of his own eyes: his body is hidden, his hands and gun shown. */
  readonly eyes?: boolean;
}

const DEG = Math.PI / 180;

/** A soldier's eyes (u). */
export const EYE_HEIGHT = 0.88;

export const LOOK_RIGS = {
  /** Above every wall and pillar (2.5 u), so one at the tank's back never blocks the view. */
  chase: { ahead: -6.5, height: 3.6, pitch: 15 * DEG, fov: 58 * DEG },
  /** On the turret roof, over the gun: high enough to see over crates (1.1 u), though shots don't clear them. */
  first: { ahead: 0.1, height: 1.5, pitch: 5 * DEG, fov: 60 * DEG },
  /** The walker's cockpit stands taller. */
  firstWalker: { ahead: 0.55, height: 1.85, pitch: 7 * DEG, fov: 60 * DEG },
  /** Over a soldier's shoulder, but still above the pillars. */
  chaseFoot: { ahead: -3.4, height: 2.7, pitch: 24 * DEG, fov: 58 * DEG },
  /** His own eyes: a crate (1.1 u) hides what is behind it, from him as well as from them. */
  firstFoot: {
    // Just ahead of his middle, where the stock of his gun sits.
    ahead: 0.01,
    height: EYE_HEIGHT,
    pitch: 1.5 * DEG,
    fov: 62 * DEG,
    near: 0.02,
    eyes: true,
  },
} as const satisfies Record<string, LookRig>;

/** The rig for `view` on a tank, on the walker's legs, or on foot. */
export function rigFor(view: 'chase' | 'first', rider: 'tank' | 'walker' | 'foot'): LookRig {
  if (rider === 'foot') {
    return view === 'chase' ? LOOK_RIGS.chaseFoot : LOOK_RIGS.firstFoot;
  }
  if (view === 'chase') {
    return LOOK_RIGS.chase;
  }
  return rider === 'walker' ? LOOK_RIGS.firstWalker : LOOK_RIGS.first;
}
