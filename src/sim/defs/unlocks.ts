/**
 * Unlocks between runs (campaign plan D8): stars earned in a run buy weapons
 * for good. Data only (rule 8); the app keeps each machine's stars and
 * unlocks (`app/unlocks`). Options, not power: an unlocked weapon is one more
 * choice, no better than the start's by its price alone.
 */

/** The weapons every player has from the start (ids in `WEAPONS`): the slice's tank. */
export const STARTING_WEAPONS: readonly string[] = ['light-cannon', 'machine-gun', 'mine-layer'];

/**
 * What each other weapon costs, in stars, by how much it changes a fight; listed cheapest first
 * (menus plan D5: re-ranked by power at about three times the first prices, Brendan: "flamethrower was only
 * 3 stars. it should be more expensive since it's a powerful weapon").
 */
export const WEAPON_COSTS: Readonly<Record<string, number>> = {
  'smoke-launcher': 4,
  barricade: 5,
  'grenade-launcher': 5,
  'heavy-mg': 6,
  'sentry-turret': 8,
  'light-missile-pod': 8,
  autocannon: 9,
  mortar: 11,
  'emp-launcher': 11,
  'chain-gun': 12,
  'heavy-rocket': 12,
  flamethrower: 14,
  'missile-pod': 14,
  plasma: 15,
  'heavy-cannon': 15,
  'flame-projector': 17,
  'swarm-launcher': 18,
  'gauss-gun': 20,
  laser: 22,
  railgun: 25,
};

/** The garage's line on each weapon: what it does, in a few words (menus plan step 3). */
export const WEAPON_LINES: Readonly<Record<string, string>> = {
  'light-cannon': 'Quick, straight shells: the steadiest damage there is',
  'machine-gun': 'Rides beside the main gun; mind the heat',
  'mine-layer': 'Drops mines behind you, armed after a second',
  'smoke-launcher': 'A cloud no one sees through: break contact, or cover a push',
  barricade: 'Stands a wall where you aim it; one at a time',
  'grenade-launcher': 'Lobs grenades over cover; hold to pick when they go off',
  'heavy-mg': 'Rides where the machine gun does: slower, harder rounds, more heat',
  'sentry-turret': 'Sets down a gun that fights on its own for a while',
  'light-missile-pod': 'Two quick missiles with a small blast, for a small hardpoint',
  autocannon: 'Bursts of six small shells, then a reload',
  mortar: 'Long-range shells onto whatever hides behind cover; fires only standing still',
  'emp-launcher': "Knocks out enemy tanks' guns and turrets for a few seconds, and mines",
  'chain-gun': 'Spins up, then pours out rounds',
  'heavy-rocket': 'One big rocket you steer while the trigger is held',
  flamethrower: 'A wide gout of fire up close that leaves tanks burning',
  'missile-pod': 'A salvo of six missiles that blow up cover',
  plasma: 'Slow, heavy bolts that hit the thickest armor as hard as the thinnest',
  'heavy-cannon': 'Big shells that punch through soldiers and break cover',
  'flame-projector': 'Lobs burning fuel over cover and leaves the ground on fire',
  'swarm-launcher': 'Hold to paint up to three targets, let go and the swarm hunts them',
  'gauss-gun': 'A fast slug that goes on through its first target',
  laser: 'A beam that hits the moment you fire, at full strength to 15 u',
  railgun: 'Charge and release: a slug through a whole line of enemies',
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
