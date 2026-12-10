import { describe, expect, it } from 'vitest';
import { EFFECTS, FLAME_BURSTS } from '../../src/render/vfx/effects';
import { POOL_SIZE, systemCapacity } from '../../src/render/vfx/particleBudget';

describe('particle budget', () => {
  it.each(FLAME_BURSTS)(
    '%s, fired every tick, never fills its systems (no dropped particles, no pulsing)',
    (name) => {
      const def = EFFECTS[name];
      // Bursts one system has alive at worst: one every POOL_SIZE ticks for the longest life.
      const alive = Math.ceil((def.lifetime[1] * 60) / POOL_SIZE);
      expect(systemCapacity(def)).toBeGreaterThanOrEqual(def.count * alive);
    },
  );
});
