import { describe, expect, it } from 'vitest';
import { EFFECTS, SCATTERED } from '../../src/render/vfx/effects';

describe('smoke screen puffs', () => {
  it('keep one color for life, so the draw order changing as puffs die never shows (P49)', () => {
    for (const def of [SCATTERED.smokeScreen, EFFECTS.smokeBurst]) {
      const colors = [def.color.start, def.color.end, ...(def.colors ?? []).map(([, c]) => c)];
      const rgb = new Set(colors.map(([r, g, b]) => `${r} ${g} ${b}`));
      expect(rgb.size).toBe(1);
    }
  });
});
