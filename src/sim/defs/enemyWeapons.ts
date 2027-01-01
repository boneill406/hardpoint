import { tuneWeapon, type WeaponTuning } from '../combat/tuneWeapon';
import type { WeaponDef } from '../combat/WeaponDef';
import { degToRad } from '../core/angles';
import { HEAVY_CANNON, LIGHT_CANNON, MACHINE_GUN } from './weapons';

// The enemies' guns (P65): the player's own weapons, weakened by a tuning, so
// there is one light cannon in the game and not two that only look alike.
// Changing a weapon in weapons.ts changes these too; a test
// (enemyWeapons.test.ts) pins what each comes to, so that never goes unnoticed.

/** The light tank's: half as hard as the player's, less than half as often, less accurate (GDD §5). */
export const LIGHT_TANK_CANNON: WeaponDef = tuneWeapon(LIGHT_CANNON, {
  damage: 0.48,
  reload: 2.22,
  shotSpeed: 0.875,
  addSpread: degToRad(3),
  // Fire telegraph (GDD §5): 0.5 s hazard sign over the barrel before each shot (M4 plan D11).
  warning: { seconds: 0.5 },
  barrel: { length: 0.95, radius: 0.06 },
});

/**
 * An allied medium tank's (a boost, `defs/boosts`): the player's gun, two
 * thirds as hard and about half as often, since a computer never tires.
 */
export const ALLY_TANK_CANNON: WeaponDef = tuneWeapon(LIGHT_CANNON, {
  damage: 0.68,
  reload: 1.8,
  addSpread: degToRad(2),
  warning: { seconds: 0.5 },
});

/**
 * The heavy tank's main gun (M7-2b): a third of the player's armor on a side
 * hit, so it warns for twice as long as a light tank does. Dodge it or be
 * behind something.
 */
export const HEAVY_TANK_CANNON: WeaponDef = tuneWeapon(HEAVY_CANNON, {
  // 30.25, as before the player's went from 55 to 75.
  damage: 30.25 / 75,
  reload: 1.6,
  shotSpeed: 0.64,
  addSpread: degToRad(2),
  warning: { seconds: 1 },
  noKnockback: true,
  barrel: { length: 1.35 },
});

/**
 * An enemy machine gun: 1 s bursts of 12 weak rounds, then 1.5 s cooling off.
 * It overheats like the player's, glowing as it does, so you can see when it
 * is safe to come out. It has to cool right down, or later bursts would be short.
 */
const ENEMY_MG: WeaponTuning = {
  damage: 0.5,
  shotSpeed: 0.9,
  addSpread: degToRad(1.5),
  heat: { capacity: 0.4, cooling: 8 / 3, rearmAt: 0 },
};

/**
 * The heavy tank's roof gun (M7-2b): chip damage between cannon shots, so
 * sitting in front of it costs something. No warning sign of its own: it would
 * sit on top of the cannon's, which is the one that matters.
 */
export const HEAVY_TANK_MG: WeaponDef = tuneWeapon(MACHINE_GUN, {
  ...ENEMY_MG,
  barrel: { length: 0.55 },
});

/**
 * The scout's gun (M7-2b3), with one warning sign per burst. Its bursts are
 * 20 rounds, 1.6 s, with the same 1.5 s to cool (playtest E15, Brendan: it
 * overheated too quickly at 12). About 5.7 damage a second if every round
 * hits (4.2 before); the threat is that it comes from every side.
 */
export const SCOUT_MG: WeaponDef = tuneWeapon(MACHINE_GUN, {
  ...ENEMY_MG,
  heat: { ...ENEMY_MG.heat, capacity: 2 / 3 },
  warning: { seconds: 0.5, burstGap: 0.2 },
  barrel: { length: 0.5 },
});
