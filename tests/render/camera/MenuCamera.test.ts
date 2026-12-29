import { describe, expect, it } from 'vitest';
import { MenuCamera, thickOfTheFight } from '../../../src/render/camera/MenuCamera';
import { Vec2 } from '../../../src/sim/core/Vec2';

const at = (x: number, z: number, side = 'a') => ({ at: new Vec2(x, z), side });

describe('MenuCamera', () => {
  it('looks between the two enemies nearest each other', () => {
    const fighters = [at(0, 0), at(1, 0), at(0, 10, 'b'), at(9, 0, 'b')];
    expect(thickOfTheFight(fighters)).toEqual(new Vec2(5, 0));
  });

  it('with one side left looks at the middle of it, and with nobody nowhere', () => {
    expect(thickOfTheFight([at(2, 0), at(4, 6)])).toEqual(new Vec2(3, 3));
    expect(thickOfTheFight([])).toBeUndefined();
  });

  it('eases after the fight and stays put when nobody is left', () => {
    const camera = new MenuCamera(0);
    camera.update([at(0, 0)], 0.1);
    const moved = camera.update([at(10, 0)], 0.1)?.at?.x ?? 0;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(2);
    expect(camera.update([], 0.1)?.at?.x).toBe(moved);
  });
});
