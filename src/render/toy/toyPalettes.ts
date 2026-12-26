import { Color3 } from '@babylonjs/core';
import type { Faction } from '../../sim/vehicles/Faction';
import type { Palette } from '../views/tank/palettes';
import { TOY_COLORS as C } from './plastic';

/** One molded plastic per side, its running gear a shade darker, as a toy tank is. */
function molded(body: string, dark: string): Palette {
  const main = Color3.FromHexString(body);
  const shade = Color3.FromHexString(dark);
  return {
    armor: main,
    armorLight: main.scale(1.08),
    armorDark: shade,
    track: shade.scale(0.8),
    trackPad: shade,
    steel: main.scale(0.92),
    lamp: main.scale(1.15),
  };
}

export const TOY_PALETTES: Readonly<Record<Faction, Palette>> = {
  player: molded(C.armyGreen, C.armyGreenDark),
  // A deeper tan than the look test's: under the game's sun and bloom the light one glowed.
  insurgent: molded('#a9854c', '#7d6136'),
};
