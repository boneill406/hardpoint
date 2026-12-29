import type { BattleDef } from '../modes/BattleMode';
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
 * The battle behind the main menu (menu battle plan): anything that fights,
 * at a power that is a heavy and a light tank, or eight light tanks' worth in
 * other mixes. At most 4 units a side keeps it to about 15 men and vehicles
 * each, for the frame rate.
 */
export const MENU_BATTLE: BattleDef = {
  side: {
    kinds: [
      RIFLE_SQUAD,
      ROCKET_TEAM,
      FLAME_SQUAD,
      GUN_SQUAD,
      LIGHT,
      LIGHT,
      SCOUT_CAR,
      HEAVY,
      HEAVY,
    ].map((unit) => ({ unit, fromTier: 1 })),
    power: { first: 60, perTier: 0 },
    mostUnits: 4,
  },
  // Each may be this much weaker (power) than the other.
  evenWithin: 12,
};
