import { describe, expect, it } from 'vitest';
import { MenuCamera, type Fighter } from '../../../src/render/camera/MenuCamera';
import { Vec2 } from '../../../src/sim/core/Vec2';

const at = (id: number, x: number, z: number, side = 'a'): Fighter => ({
  id,
  at: new Vec2(x, z),
  side,
});
const FRAME = 1 / 60;

describe('MenuCamera', () => {
  it('opens between the two enemies nearest each other', () => {
    const fighters = [at(1, 0, 0), at(2, 1, 0), at(3, 0, 10, 'b'), at(4, 9, 0, 'b')];
    expect(new MenuCamera(0).update(fighters, FRAME)?.at).toEqual(new Vec2(5, 0));
  });

  it('with one side left looks at the middle of it, and with nobody nowhere', () => {
    expect(new MenuCamera(0).update([at(1, 2, 0), at(2, 4, 6)], FRAME)?.at).toEqual(new Vec2(3, 3));
    expect(new MenuCamera(0).update([], FRAME)).toBeUndefined();
  });

  it('two fights taking turns at being the closest do not pull it to and fro', () => {
    const camera = new MenuCamera(0);
    let furthest = 0;
    let first: number | undefined;
    for (let i = 0; i < 60 * 30; i++) {
      const wobble = Math.floor(i / 30) % 2 === 0 ? 1 : -1;
      const fighters = [
        at(1, -10, 0),
        at(2, -10, 6 + wobble, 'b'),
        at(3, 10, 0),
        at(4, 10, 6 - wobble, 'b'),
      ];
      const x = camera.update(fighters, FRAME)?.at?.x ?? 0;
      first ??= x;
      furthest = Math.max(furthest, Math.abs(x - first));
    }
    expect(furthest).toBeLessThan(0.5);
  });

  it('lingers on a fight decided, then goes to the next gently and stops there', () => {
    const camera = new MenuCamera(0);
    const [a, b, c, d] = [at(1, -10, 0), at(2, -10, 4, 'b'), at(3, 10, 0), at(4, 10, 6, 'b')];
    camera.update([a, b, c, d], FRAME);
    let last = -10;
    let fastest = 0;
    for (let i = 0; i < 60 * 15; i++) {
      const x = camera.update([a, c, d], FRAME)?.at?.x ?? 0;
      if (i < 60 * 2) {
        expect(x).toBeCloseTo(-10, 5);
      }
      fastest = Math.max(fastest, Math.abs(x - last) / FRAME);
      last = x;
    }
    expect(fastest).toBeLessThanOrEqual(5.01);
    expect(last).toBeCloseTo(10, 0);
  });

  it('goes round to a side the fight is not hidden from, and drifts on from there', () => {
    const camera = new MenuCamera(0);
    // Only from headings past 40° is anything in view.
    const isClear = (fighter: Fighter, to: Vec2): boolean =>
      fighter.at.sub(to).heading() > (40 * Math.PI) / 180;
    let heading = 0;
    let fastest = 0;
    for (let i = 0; i < 60 * 12; i++) {
      const next = camera.update([at(1, 0, 0), at(2, 0, 4, 'b')], FRAME, isClear)?.heading ?? 0;
      fastest = Math.max(fastest, Math.abs(next - heading) / FRAME);
      heading = next;
    }
    expect(heading).toBeGreaterThan((40 * Math.PI) / 180);
    expect(heading).toBeLessThan((90 * Math.PI) / 180);
    expect(fastest).toBeLessThan((10.1 * Math.PI) / 180);
  });
});
