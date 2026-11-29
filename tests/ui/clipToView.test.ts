import { describe, expect, it } from 'vitest';
import { clipToView } from '../../src/ui/clipToView';

const tank = { x: 500, y: 400 };

describe('clipToView', () => {
  it('on screen: the reticle sits on what the aim line hits', () => {
    expect(clipToView(tank, { x: 700, y: 200 }, 1000, 800, 20)).toEqual({ x: 700, y: 200 });
  });

  it('off screen: it stops at the inset edge, along the line from the tank', () => {
    expect(clipToView(tank, { x: 1500, y: 400 }, 1000, 800, 20)).toEqual({ x: 980, y: 400 });
    const top = clipToView(tank, { x: 500, y: -1000 }, 1000, 800, 20);
    expect(top.x).toBeCloseTo(500, 9);
    expect(top.y).toBeCloseTo(20, 9);
  });

  it('diagonally off a corner: whichever edge it reaches first', () => {
    const point = clipToView(tank, { x: 1500, y: -600 }, 1000, 800, 20);
    expect(point.y).toBeCloseTo(20, 9);
    expect(point.x).toBeCloseTo(880, 9);
  });
});
