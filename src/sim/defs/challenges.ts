/** What a challenge counts. Lifetime counts come from the player's stats, the rest from their records. */
export type ChallengeGoal =
  /** Enemies destroyed, of one kind (`VehicleDef.name`) or any. */
  | { readonly kind: 'kills'; readonly enemy?: string; readonly count: number }
  | { readonly kind: 'runOver'; readonly count: number }
  /** Destroyed by what you put down. */
  | { readonly kind: 'utilityKills'; readonly count: number }
  /** Different weapons that have destroyed something. */
  | { readonly kind: 'weapons'; readonly count: number }
  /** Waves cleared in one run, in one vehicle (`VehicleDef.name`) or any. */
  | {
      readonly kind: 'waves';
      readonly count: number;
      readonly vehicle?: string;
      readonly coop?: true;
    }
  /** Different maps with this many waves cleared in one run. */
  | { readonly kind: 'maps'; readonly waves: number; readonly count: number }
  /** Campaign rooms held in one run. */
  | { readonly kind: 'rooms'; readonly count: number };

/** A goal that pays stars once (garage plan step 6). Data only (rule 8). */
export interface ChallengeDef {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly goal: ChallengeGoal;
  readonly stars: number;
}

/** The names enemies and vehicles go by in the stats. */
const HEAVY = 'Heavy tank';
const SCOUT = 'Scout';
const WALKER = 'Walker';

/**
 * Easiest first in each group. Pay is by effort, and all of it together is
 * under a third of what the garage sells, so stars still come mostly from
 * playing. First guesses, to tune by play.
 */
export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'kills-25',
    name: 'Warmed up',
    text: 'Destroy 25 enemies',
    goal: { kind: 'kills', count: 25 },
    stars: 2,
  },
  {
    id: 'kills-250',
    name: 'Veteran',
    text: 'Destroy 250 enemies',
    goal: { kind: 'kills', count: 250 },
    stars: 5,
  },
  {
    id: 'kills-1000',
    name: 'One thousand',
    text: 'Destroy 1,000 enemies',
    goal: { kind: 'kills', count: 1000 },
    stars: 10,
  },
  {
    id: 'scouts-25',
    name: 'Pest control',
    text: 'Destroy 25 scouts',
    goal: { kind: 'kills', enemy: SCOUT, count: 25 },
    stars: 3,
  },
  {
    id: 'heavies-25',
    name: 'Heavy metal',
    text: 'Destroy 25 heavy tanks',
    goal: { kind: 'kills', enemy: HEAVY, count: 25 },
    stars: 5,
  },
  {
    id: 'run-over-25',
    name: 'Road rage',
    text: 'Run over 25 soldiers',
    goal: { kind: 'runOver', count: 25 },
    stars: 3,
  },
  {
    id: 'utility-25',
    name: 'Set and forget',
    text: 'Destroy 25 enemies with mines and sentries',
    goal: { kind: 'utilityKills', count: 25 },
    stars: 4,
  },
  {
    id: 'weapons-8',
    name: 'Collector',
    text: 'Destroy something with 8 different weapons',
    goal: { kind: 'weapons', count: 8 },
    stars: 5,
  },
  {
    id: 'waves-5',
    name: 'Holding',
    text: 'Clear 5 waves in one run',
    goal: { kind: 'waves', count: 5 },
    stars: 3,
  },
  {
    id: 'waves-10',
    name: 'Dug in',
    text: 'Clear 10 waves in one run',
    goal: { kind: 'waves', count: 10 },
    stars: 8,
  },
  {
    id: 'maps-5',
    name: 'Grand tour',
    text: 'Clear 3 waves on each of 5 maps',
    goal: { kind: 'maps', waves: 3, count: 5 },
    stars: 6,
  },
  {
    id: 'waves-heavy',
    name: 'Slow and steady',
    text: 'Clear 5 waves in a heavy tank',
    goal: { kind: 'waves', count: 5, vehicle: HEAVY },
    stars: 4,
  },
  {
    id: 'waves-walker',
    name: 'Long legs',
    text: 'Clear 5 waves in a walker',
    goal: { kind: 'waves', count: 5, vehicle: WALKER },
    stars: 5,
  },
  {
    id: 'waves-scout',
    name: 'Thin skin',
    text: 'Clear 5 waves in a scout',
    goal: { kind: 'waves', count: 5, vehicle: SCOUT },
    stars: 6,
  },
  {
    id: 'waves-coop',
    name: 'Two of us',
    text: 'Clear 5 waves with another player',
    goal: { kind: 'waves', count: 5, coop: true },
    stars: 4,
  },
  {
    id: 'rooms-3',
    name: 'Room by room',
    text: 'Hold 3 rooms in one campaign',
    goal: { kind: 'rooms', count: 3 },
    stars: 4,
  },
  {
    id: 'rooms-10',
    name: 'The whole floor',
    text: 'Hold all 10 rooms of a campaign',
    goal: { kind: 'rooms', count: 10 },
    stars: 12,
  },
];
