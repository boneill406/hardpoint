import { describe, expect, it } from 'vitest';
import { previewShapes } from '../../src/ui/mapPreview';
import { WAVE_MAPS } from '../../src/sim/defs/waveMaps';

describe('map preview (menus plan step 5)', () => {
  it('draws the room from above, up the picture being +z, walls around it', () => {
    const room = WAVE_MAPS['center-block']; // 40 × 34, one 15 × 15 block in the middle
    const shapes = previewShapes(room, 4);
    expect(shapes.width).toBe((40 + 2) * 4);
    expect(shapes.height).toBe((34 + 2) * 4);
    expect(shapes.pillars).toEqual([
      { x: (21 - 7.5) * 4, y: (18 - 7.5) * 4, width: 60, height: 60 },
    ]);
    expect(shapes.start.y).toBeGreaterThan(shapes.height / 2); // you start low on the screen
    const top = shapes.gates.filter((gate) => gate.y === 4);
    expect(top).toHaveLength(2); // the two gates on the far wall, at its inner face
  });
});
