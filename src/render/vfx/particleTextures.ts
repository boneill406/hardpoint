import { DynamicTexture } from '@babylonjs/core';
import type { Scene, Texture } from '@babylonjs/core';
import type { ParticleTexture } from './effects';

const SIZE = 64;

/**
 * Particle textures drawn in code at startup (M6-1a): a soft dot, a smoke
 * puff and a spark glow. Kenney's CC0 pack (plan D3) blocks automated
 * downloads, and these simple shapes need no files or licences; a downloaded
 * pack can replace this module later without touching the effects.
 */
export function createParticleTextures(scene: Scene): Record<ParticleTexture, Texture> {
  return {
    soft: draw(scene, 'vfx-soft', drawSoft),
    smoke: draw(scene, 'vfx-smoke', drawSmoke),
    spark: draw(scene, 'vfx-spark', drawSpark),
    billow: drawBillow(scene),
  };
}

type Painter = (context: CanvasRenderingContext2D) => void;

function draw(scene: Scene, name: string, paint: Painter): Texture {
  const texture = new DynamicTexture(name, { width: SIZE, height: SIZE }, scene, false);
  texture.hasAlpha = true;
  const context = texture.getContext() as CanvasRenderingContext2D;
  context.clearRect(0, 0, SIZE, SIZE);
  paint(context);
  whiten(context);
  texture.update();
  return texture;
}

/**
 * Every pixel pure white, keeping only its alpha. Browsers dither canvas
 * gradients a little differently in each channel; where a puff is nearly
 * transparent, un-premultiplying blows that noise up into red, green and blue
 * specks (Brendan saw them in smoke). Colour comes from the effect, not here.
 */
function whiten(context: CanvasRenderingContext2D): void {
  const image = context.getImageData(0, 0, SIZE, SIZE);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
  }
  context.putImageData(image, 0, 0);
}

/** Smoke screen puffs are big on screen: a finer texture. */
const BILLOW_SIZE = 128;

/**
 * A shaded puff for smoke screens (walker spike; Brendan: flat white didn't
 * read as smoke): a cluster of round lumps, each lit from above (light on top,
 * darker underneath), so the cloud has volume; then made grey (equal channels,
 * no colour specks) and faded out toward the quad's edge.
 */
function drawBillow(scene: Scene): Texture {
  const size = BILLOW_SIZE;
  const texture = new DynamicTexture('vfx-billow', { width: size, height: size }, scene, true);
  texture.hasAlpha = true;
  const context = texture.getContext() as CanvasRenderingContext2D;
  context.clearRect(0, 0, size, size);
  let seed = 11;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 9; i++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * size * 0.17;
    const x = size / 2 + Math.cos(angle) * distance;
    const y = size / 2 + Math.sin(angle) * distance + size * 0.03;
    const r = size * (0.17 + random() * 0.1);
    // Lit from above: the bright spot sits up and a little left of the lump's middle.
    const gradient = context.createRadialGradient(x - r * 0.25, y - r * 0.4, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.55, 'rgba(205,205,205,0.9)');
    gradient.addColorStop(0.85, 'rgba(150,150,150,0.55)');
    gradient.addColorStop(1, 'rgba(130,130,130,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  greyAndVignette(context, size);
  texture.update();
  return texture;
}

/** Equal channels (their mean) and alpha falling to 0 by the quad's edge, so no square shows. */
function greyAndVignette(context: CanvasRenderingContext2D, size: number): void {
  const image = context.getImageData(0, 0, size, size);
  const { data } = image;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grey = Math.round(((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)) / 3);
      data[i] = grey;
      data[i + 1] = grey;
      data[i + 2] = grey;
      const out = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
      const edge = Math.min(1, Math.max(0, (1 - out) / 0.3));
      data[i + 3] = Math.round((data[i + 3] ?? 0) * edge);
    }
  }
  context.putImageData(image, 0, 0);
}

/** White, fading smoothly to transparent at the edge. */
function drawSoft(context: CanvasRenderingContext2D): void {
  const gradient = radial(context, SIZE / 2, SIZE / 2, SIZE / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, SIZE, SIZE);
}

/**
 * A lumpy puff: overlapping soft blobs, placed by a fixed pseudo-random
 * sequence so the texture is the same every load.
 */
function drawSmoke(context: CanvasRenderingContext2D): void {
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // A soft, nearly full base so the puff fills its quad (a faint centre reads as a dot)...
  const base = radial(context, SIZE / 2, SIZE / 2, SIZE / 2);
  base.addColorStop(0, 'rgba(255,255,255,0.75)');
  base.addColorStop(0.6, 'rgba(255,255,255,0.4)');
  base.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = base;
  context.fillRect(0, 0, SIZE, SIZE);
  // ...with lumps on top for texture.
  for (let i = 0; i < 10; i++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * SIZE * 0.22;
    const x = SIZE / 2 + Math.cos(angle) * distance;
    const y = SIZE / 2 + Math.sin(angle) * distance;
    const radius = SIZE * (0.18 + random() * 0.14);
    const gradient = radial(context, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, SIZE, SIZE);
  }
}

/** A hot core with a tight glow: reads as a streak once stretched along its motion. */
function drawSpark(context: CanvasRenderingContext2D): void {
  const gradient = radial(context, SIZE / 2, SIZE / 2, SIZE / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, SIZE, SIZE);
}

function radial(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): CanvasGradient {
  return context.createRadialGradient(x, y, 0, x, y, r);
}
