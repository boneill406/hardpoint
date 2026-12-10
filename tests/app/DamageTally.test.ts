import { describe, expect, it } from 'vitest';
import { DamageTally } from '../../src/app/DamageTally';
import { Vec2 } from '../../src/sim/core/Vec2';

describe('DamageTally', () => {
  it('sums a target’s ticks of damage into one number every 0.25 s', () => {
    const tally = new DamageTally(0.25);
    for (let frame = 0; frame < 14; frame++) {
      tally.add(2, new Vec2(0, frame), 0.5);
      expect(tally.update(1 / 60)).toEqual([]);
    }
    tally.add(2, new Vec2(0, 99), 0.5);
    expect(tally.update(1 / 60)).toEqual([{ target: 2, point: new Vec2(0, 99), damage: 7.5 }]);
  });

  it('keeps targets apart, and starts again after each number', () => {
    const tally = new DamageTally(0.25);
    tally.add(2, Vec2.ZERO, 1);
    tally.add(3, Vec2.ZERO, 2);
    expect(tally.update(0.3)).toEqual([
      { target: 2, point: Vec2.ZERO, damage: 1 },
      { target: 3, point: Vec2.ZERO, damage: 2 },
    ]);
    expect(tally.update(0.3)).toEqual([]);
  });
});
