import { Color3 } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { Livery } from '../../../sim/vehicles/VehicleDef';
import { isMoldedLook } from '../../toy/toyLook';
import { TOY_PALETTES } from '../../toy/toyPalettes';
import { PAINT_COLORS } from './paints';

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

/**
 * A vehicle's colors as drawn now: its side's, with its armor in the paint it
 * wears. In the classic toy look each side is one molded plastic, paint or no (T-303).
 */
export function paletteFor(faction: Faction, livery?: Livery): Palette {
  if (isMoldedLook()) {
    return TOY_PALETTES[faction];
  }
  const paint = PAINT_COLORS[livery?.paint ?? ''];
  if (paint === undefined) {
    return PALETTES[faction];
  }
  return {
    ...PALETTES[faction],
    armor: Color3.FromHexString(paint.armor),
    armorLight: Color3.FromHexString(paint.light),
    armorDark: Color3.FromHexString(paint.dark),
  };
}
