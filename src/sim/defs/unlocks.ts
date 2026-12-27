/**
 * Unlocks between runs (campaign plan D8): stars earned in a run buy weapons
 * for good. Data only (rule 8); the app keeps each machine's stars and
 * unlocks (`app/unlocks`). Options, not power: an unlocked weapon is one more
 * choice, no better than the start's by its price alone.
 */

/** The weapons every player has from the start (ids in `WEAPONS`): the slice's tank. */
export const STARTING_WEAPONS: readonly string[] = ['light-cannon', 'machine-gun', 'mine-layer'];

/** What each other weapon costs, in stars, by how much it changes a fight; listed cheapest first. */
export const WEAPON_COSTS: Readonly<Record<string, number>> = {
  'smoke-launcher': 2,
  'grenade-launcher': 2,
  barricade: 2,
  'heavy-mg': 2,
  autocannon: 3,
  flamethrower: 3,
  'light-missile-pod': 3,
  'sentry-turret': 3,
  mortar: 4,
  'chain-gun': 4,
  'heavy-rocket': 4,
  'emp-launcher': 4,
  'heavy-cannon': 5,
  'missile-pod': 5,
  'flame-projector': 5,
  plasma: 5,
  'gauss-gun': 6,
  'swarm-launcher': 6,
  laser: 7,
  railgun: 8,
};

/** How a run earns stars: wave runs by waves cleared, the campaign by rooms taken; both by kills and a win. */
export interface StarRules {
  readonly perRoom: number;
  /** A star for each this many waves cleared (a wave run). */
  readonly wavesPerStar: number;
  /** A star for each this many kills of yours. */
  readonly killsPerStar: number;
  readonly victory: number;
}

export const STAR_RULES: StarRules = { perRoom: 1, wavesPerStar: 5, killsPerStar: 25, victory: 3 };
