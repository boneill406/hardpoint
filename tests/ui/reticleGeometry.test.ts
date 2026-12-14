import { describe, expect, it } from 'vitest';
import {
  CENTER_MARKS,
  CENTER_STROKE,
  DEFAULT_CROSSHAIR,
  RETICLE_PRESETS,
  RETICLE_SHAPES,
  clampStyle,
  type CrosshairStyle,
} from '../../src/ui/crosshairStyle';
import { centerParts, partReach, shapeParts } from '../../src/ui/reticleGeometry';

/** Every shape with every center mark, at a few sizes, after clamping. */
function everyReticle(): CrosshairStyle[] {
  const styles: CrosshairStyle[] = [];
  for (const shape of RETICLE_SHAPES) {
    for (const center of CENTER_MARKS) {
      for (const [radius, length, centerSize, separation] of [
        [13, 6, 3, 3],
        [8, 20, 20, 10],
        [25, 3, 12, 0],
        [4, 1, 1.5, 0],
      ] as const) {
        styles.push(
          clampStyle({
            ...DEFAULT_CROSSHAIR,
            reticle: {
              ...DEFAULT_CROSSHAIR.reticle,
              shape: shape.id,
              center: center.id,
              radius,
              length,
              centerSize,
              separation,
            },
          }),
        );
      }
    }
  }
  return styles;
}

describe('reticle', () => {
  it('every outer shape stays on or inside the inner circle', () => {
    for (const style of everyReticle()) {
      const { far } = partReach(shapeParts(style.reticle));
      expect(far).toBeLessThanOrEqual(style.reticle.radius + 1e-9);
    }
  });

  it('every center mark stays within its size', () => {
    for (const style of everyReticle()) {
      const { far } = partReach(centerParts(style.reticle));
      expect(far).toBeLessThanOrEqual(style.reticle.centerSize / 2 + 1e-9);
    }
  });

  it('the center mark keeps its separation from the outer shape (strokes included)', () => {
    for (const style of everyReticle()) {
      const { reticle } = style;
      if (reticle.shape === 'none' || reticle.center === 'none') continue;
      const shape = partReach(shapeParts(reticle)).near - reticle.thickness / 2;
      const center = partReach(centerParts(reticle)).far + CENTER_STROKE / 2;
      expect(shape - center).toBeGreaterThanOrEqual(reticle.separation - 0.02);
    }
  });

  it('the T-cross has no top arm; the gap cross has four', () => {
    const reticle = { ...DEFAULT_CROSSHAIR.reticle, shape: 't-cross' as const };
    const parts = shapeParts(reticle);
    expect(parts).toHaveLength(3);
    for (const part of parts) {
      if (part.kind === 'line') expect(part.to.y).toBeGreaterThanOrEqual(-1e-9);
    }
    expect(shapeParts({ ...reticle, shape: 'gap-cross' })).toHaveLength(4);
  });

  it('the default is a ring with a center dot', () => {
    expect(shapeParts(DEFAULT_CROSSHAIR.reticle)).toEqual([
      { kind: 'circle', radius: 13, filled: false },
    ]);
    expect(centerParts(DEFAULT_CROSSHAIR.reticle)).toEqual([
      { kind: 'circle', radius: 1.5, filled: true },
    ]);
  });

  it('every preset survives clamping at the default sizes unchanged', () => {
    for (const preset of RETICLE_PRESETS) {
      const style = clampStyle({
        ...DEFAULT_CROSSHAIR,
        reticle: { ...DEFAULT_CROSSHAIR.reticle, ...preset },
      });
      expect(style.reticle.centerSize).toBe(preset.centerSize);
      expect(style.reticle.length).toBe(preset.length);
    }
  });
});
