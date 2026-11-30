import { DefaultRenderingPipeline } from '@babylonjs/core';
import type { Camera, Scene } from '@babylonjs/core';

/**
 * Bloom tuning (M6-5, plan D15). Only pixels brighter than `threshold`
 * (luminance, 0..1) glow, so muzzle flashes, fire, sparks, tracers and the
 * hit and heat glows bloom while the arena stays crisp.
 */
export const BLOOM = {
  threshold: 0.72,
  /** How strongly the glow is added back (0..1). */
  weight: 0.35,
  /** Blur size in pixels: how far the glow spreads. */
  kernel: 48,
  /** Resolution of the glow pass relative to the screen (lower is cheaper and softer). */
  scale: 0.5,
  /**
   * Multisampling for the pipeline's render target. 1 = none: 4× MSAA multiplied
   * the cost of every pixel (bloom cost ~8 fps on Brendan's machine); FXAA, one
   * cheap pass at the end, smooths edges instead (M7 quick wins).
   */
  samples: 1,
} as const;

/**
 * Bloom (M6-5): bright pixels bleed a soft glow into their surroundings, like
 * light in a camera lens. Babylon's standard pipeline with only bloom and FXAA
 * (rendering through the pipeline bypasses the canvas's own anti-aliasing).
 */
export function createBloom(scene: Scene, camera: Camera): DefaultRenderingPipeline {
  const pipeline = new DefaultRenderingPipeline('bloom', true, scene, [camera]);
  pipeline.samples = BLOOM.samples;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = BLOOM.threshold;
  pipeline.bloomWeight = BLOOM.weight;
  pipeline.bloomKernel = BLOOM.kernel;
  pipeline.bloomScale = BLOOM.scale;
  pipeline.fxaaEnabled = true;
  pipeline.imageProcessingEnabled = false;
  return pipeline;
}
