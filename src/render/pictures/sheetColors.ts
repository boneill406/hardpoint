import type { BaseTexture } from '@babylonjs/core';

/** Kept this big (px a side): a card shows a soldier about 60 px tall. */
const SIZE = 512;

/** A color, channels 0..1. */
type Rgb = readonly [number, number, number];

const sheets = new WeakMap<BaseTexture, Uint8ClampedArray>();

/**
 * Reads a texture's image, so pictures made without the graphics card
 * (`ModelPictures`) can use its colors. Told once, while loading; until it is
 * done, or if it fails, `sheetColor` has none to give.
 */
export async function readSheet(texture: BaseTexture, url: string): Promise<void> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return; // a sheet that didn't load: the parts are drawn plain
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context !== null) {
    context.drawImage(image, 0, 0, SIZE, SIZE);
    sheets.set(texture, context.getImageData(0, 0, SIZE, SIZE).data);
  }
}

/** The texture's color at `u`, `v` (v down from the image's top); undefined for one not read. */
export function sheetColor(texture: BaseTexture, u: number, v: number): Rgb | undefined {
  const pixels = sheets.get(texture);
  if (pixels === undefined) {
    return undefined;
  }
  const along = (share: number): number =>
    Math.min(SIZE - 1, Math.floor((share - Math.floor(share)) * SIZE));
  const at = (along(v) * SIZE + along(u)) * 4;
  const channel = (offset: number): number => (pixels[at + offset] ?? 0) / 255;
  return [channel(0), channel(1), channel(2)];
}
