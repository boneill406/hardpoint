import { Color3 } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import { isMoldedLook } from '../../toy/toyLook';
import { TOY_PALETTES } from '../../toy/toyPalettes';

/** A side's colors, shared by all its tanks: their shapes tell them apart (M7-2b2). */
export interface Palette {
  readonly armor: Color3;
  readonly armorLight: Color3;
  readonly armorDark: Color3;
  readonly track: Color3;
  readonly trackPad: Color3;
  readonly steel: Color3;
  readonly lamp: Color3;
}

export const PALETTES: Readonly<Record<Faction, Palette>> = {
  // The prototype's olive drab.
  player: {
    armor: Color3.FromHexString('#526345'),
    armorLight: Color3.FromHexString('#788764'),
    armorDark: Color3.FromHexString('#354334'),
    track: Color3.FromHexString('#202729'),
    trackPad: Color3.FromHexString('#4a5250'),
    steel: Color3.FromHexString('#53605c'),
    lamp: Color3.FromHexString('#d0a33c'),
  },
  // Insurgent sand and rust (GDD §5).
  insurgent: {
    armor: Color3.FromHexString('#8a6a3e'),
    armorLight: Color3.FromHexString('#a88a58'),
    armorDark: Color3.FromHexString('#5a4528'),
    track: Color3.FromHexString('#2a2522'),
    trackPad: Color3.FromHexString('#57504a'),
    steel: Color3.FromHexString('#5f5a52'),
    lamp: Color3.FromHexString('#d06a3c'),
  },
};

/** A side's colors as drawn now: one molded plastic in the classic toy look. */
export function paletteFor(faction: Faction): Palette {
  return isMoldedLook() ? TOY_PALETTES[faction] : PALETTES[faction];
}
