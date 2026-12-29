import type { AllyDef } from '../modes/WaveDef';
import {
  FLAME_SQUAD,
  GUN_SQUAD,
  HEAVY,
  LIGHT,
  RIFLE_SQUAD,
  ROCKET_TEAM,
  SCOUT_CAR,
} from './enemies';

/**
 * Computer allies in a wave run (Brendan, 2026-12-26): the enemies' own kinds
 * and AI on your side, in your colors. Squads only to start; light tanks and
 * scouts from wave 6, heavies from wave 11. Power is a unit's threat
 * (`unitPower`: a rifle squad 15, a light tank 7, a heavy 50): 32 at first,
 * 24 more at each checkpoint (20 and 18 until 2026-12-28, when Brendan found
 * them little help: they made 1 kill in 50 in waves 1–5 and were all down by
 * wave 4). `?allies=off` leaves them out.
 */
export const ALLIES: AllyDef = {
  kinds: [
    { unit: RIFLE_SQUAD, fromTier: 1 },
    { unit: ROCKET_TEAM, fromTier: 1 },
    { unit: FLAME_SQUAD, fromTier: 1 },
    { unit: GUN_SQUAD, fromTier: 1 },
    { unit: LIGHT, fromTier: 2 },
    { unit: SCOUT_CAR, fromTier: 2 },
    { unit: HEAVY, fromTier: 3 },
  ],
  power: { first: 32, perTier: 24 },
  mostUnits: 6,
};

/** The campaign's: weaker than a wave run's and fewer at once (2026-12-28: they outnumbered the enemies 2 to 1). */
export const CAMPAIGN_ALLIES: AllyDef = {
  ...ALLIES,
  power: { first: 20, perTier: 18 },
  mostUnits: 4,
};
