import { describe, expect, it } from 'vitest';
import { LOOK_RIGS, rigFor } from '../../../src/render/camera/lookPose';
import { PROP_HEIGHT } from '../../../src/sim/defs/arenas';

describe('rigFor', () => {
  it('on foot the eyes are below a crate, so cover hides what is behind it', () => {
    const eyes = rigFor('first', 'foot');
    expect(eyes.height).toBeLessThan(PROP_HEIGHT.crate);
    expect(eyes.eyes).toBe(true);
  });

  it('tanks and the walker keep their own rigs', () => {
    expect(rigFor('chase', 'tank')).toBe(LOOK_RIGS.chase);
    expect(rigFor('first', 'tank')).toBe(LOOK_RIGS.first);
    expect(rigFor('first', 'walker')).toBe(LOOK_RIGS.firstWalker);
    expect(rigFor('chase', 'foot').height).toBeGreaterThan(PROP_HEIGHT.pillar);
  });
});
