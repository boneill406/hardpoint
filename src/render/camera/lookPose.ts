/** The player's view (spike): the game's own overhead one, behind the tank, or from its turret. */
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
}

const DEG = Math.PI / 180;

export const LOOK_RIGS = {
  /** Above every wall and pillar (2.5 u), so one at the tank's back never blocks the view. */
  chase: { ahead: -6.5, height: 3.6, pitch: 15 * DEG, fov: 58 * DEG },
  /** On the turret roof, over the gun: high enough to see over crates (1.1 u), though shots don't clear them. */
  first: { ahead: 0.1, height: 1.5, pitch: 5 * DEG, fov: 60 * DEG },
  /** The walker's cockpit stands taller. */
  firstWalker: { ahead: 0.55, height: 1.85, pitch: 7 * DEG, fov: 60 * DEG },
} as const satisfies Record<string, LookRig>;
