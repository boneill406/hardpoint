import { Color3, StandardMaterial } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';

/** Toy colors: army men's green and tan, and the brick world's. */
export const TOY_COLORS = {
  armyGreen: '#58792f',
  armyGreenDark: '#3f5a22',
  armyTan: '#c9a66b',
  armyTanDark: '#9c7d49',
  brickGreen: '#3c7a3a',
  brickTan: '#d6bf8a',
  brickDarkTan: '#9a7f52',
  brickGray: '#7c8287',
  brickDarkGray: '#4a4f54',
  brickBlack: '#26292c',
  brickRed: '#a8322b',
  brickBlue: '#2f5f9e',
  brickYellow: '#e6b52a',
  brickWhite: '#e9e7df',
  brickSkin: '#e7c08e',
  baseplate: '#3d7a33',
} as const;

const made = new Map<string, StandardMaterial>();

/**
 * Molded plastic: one flat color with a soft, wide highlight, so a toy reads
 * as a single piece of plastic under the game's sun. Shared by color.
 */
export function plastic(scene: Scene, hex: string, shine = 0.4): StandardMaterial {
  const key = `${hex}-${String(shine)}`;
  const known = made.get(key);
  if (known !== undefined) {
    return known;
  }
  const look = new StandardMaterial(`plastic-${key}`, scene);
  look.diffuseColor = Color3.FromHexString(hex);
  look.specularColor = new Color3(shine, shine, shine);
  look.specularPower = 40;
  look.emissiveColor = Color3.FromHexString(hex).scale(0.08);
  made.set(key, look);
  return look;
}

/** Painted or bare wood: no shine. */
export function matte(scene: Scene, hex: string): StandardMaterial {
  const key = `matte-${hex}`;
  const known = made.get(key);
  if (known !== undefined) {
    return known;
  }
  const look = new StandardMaterial(key, scene);
  look.diffuseColor = Color3.FromHexString(hex);
  look.specularColor = new Color3(0.05, 0.05, 0.05);
  made.set(key, look);
  return look;
}
