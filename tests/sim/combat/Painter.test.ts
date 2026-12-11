import { describe, expect, it } from 'vitest';
import { Painter } from '../../../src/sim/combat/Painter';
import { TICK_SECONDS } from '../../../src/sim/core/time';

const PAINT = { range: 30, angle: 0.2, paintSeconds: 0.25, maxTargets: 2 };
const PAINT_TICKS = 15;

function painted(painter: Painter, seen: readonly number[], ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    painter.update(TICK_SECONDS, true, seen);
  }
}

describe('Painter', () => {
  it('paints a target after 0.25 s in the cone, not before', () => {
    const painter = new Painter(PAINT, 1);
    painted(painter, [5], PAINT_TICKS - 1);
    expect(painter.targets).toEqual([]);
    painted(painter, [5], 1);
    expect(painter.targets).toEqual([5]);
  });

  it('leaving the cone starts its time again', () => {
    const painter = new Painter(PAINT, 1);
    painted(painter, [5], PAINT_TICKS - 1);
    painted(painter, [], 1);
    painted(painter, [5], PAINT_TICKS - 1);
    expect(painter.targets).toEqual([]);
  });

  it('once painted, stays painted out of the cone; at most maxTargets', () => {
    const painter = new Painter(PAINT, 1);
    painted(painter, [5, 6, 7], PAINT_TICKS);
    expect(painter.targets).toEqual([5, 6]);
    painted(painter, [], 30);
    expect(painter.targets).toEqual([5, 6]);
  });

  it('on release the volley takes the painted targets in turn, and the paint clears', () => {
    const painter = new Painter(PAINT, 1);
    painted(painter, [5, 6], PAINT_TICKS);
    painter.update(TICK_SECONDS, false, []);
    expect(painter.targets).toEqual([]);
    expect([1, 2, 3, 4, 5].map(() => painter.nextTarget())).toEqual([5, 6, 5, 6, 5]);
  });

  it('in groups: each painted target gets a whole group of rockets, in the order painted', () => {
    const painter = new Painter(PAINT, 3);
    painted(painter, [5, 6], PAINT_TICKS);
    expect(painter.update(TICK_SECONDS, false, [])).toBe(true);
    expect(painter.volleyTargets).toBe(2);
    expect([1, 2, 3, 4, 5, 6].map(() => painter.nextTarget())).toEqual([5, 5, 5, 6, 6, 6]);
  });

  it('nothing painted: no targets for the volley', () => {
    const painter = new Painter(PAINT, 1);
    painted(painter, [], 30);
    painter.update(TICK_SECONDS, false, []);
    expect(painter.nextTarget()).toBeUndefined();
  });
});
