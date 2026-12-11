import { describe, expect, it } from 'vitest';
import { StickAim } from '../../src/input/StickAim';
import { angleDelta } from '../../src/sim/core/angles';
import { Vec2 } from '../../src/sim/core/Vec2';

const DEF = { followFrom: 0.5, turnRate: 3 };
const dt = 1 / 60;

describe('StickAim', () => {
  it('no aim until the stick is first pushed; the first push aims straight there', () => {
    const aim = new StickAim(DEF);
    expect(aim.update(Vec2.ZERO, dt)).toBeUndefined();
    expect(aim.update(new Vec2(0.3, 0), dt)).toBeUndefined();
    expect(aim.update(new Vec2(1, 0), dt)?.heading()).toBeCloseTo(Math.PI / 2, 9);
  });

  it('then swings toward a new direction at the capped rate, not in one jump', () => {
    const aim = new StickAim(DEF);
    aim.update(new Vec2(0, 1), dt); // heading 0
    const after = aim.update(new Vec2(1, 0), 0.1); // full push toward π/2
    expect(after?.heading()).toBeCloseTo(0.3, 9);
  });

  it('a partial push swings slower: fine control', () => {
    const full = new StickAim(DEF);
    const half = new StickAim(DEF);
    full.update(new Vec2(0, 1), dt);
    half.update(new Vec2(0, 1), dt);
    const a = full.update(new Vec2(1, 0), 0.1)?.heading() ?? 0;
    const b = half.update(new Vec2(0.6, 0), 0.1)?.heading() ?? 0;
    expect(b).toBeCloseTo(a * 0.6, 9);
  });

  it('holds while the stick is near center, so letting go never flicks the aim', () => {
    const aim = new StickAim(DEF);
    aim.update(new Vec2(0, 1), dt);
    // The stick springing back passes through small pushes in odd directions.
    aim.update(new Vec2(-0.4, -0.1), dt);
    aim.update(new Vec2(0.2, -0.3), dt);
    expect(aim.update(Vec2.ZERO, dt)?.heading()).toBeCloseTo(0, 9);
  });

  it('takes the short way round', () => {
    const aim = new StickAim(DEF);
    aim.update(Vec2.fromHeading(3), dt);
    const next = aim.update(Vec2.fromHeading(-3), 0.05)?.heading() ?? 0;
    expect(Math.abs(angleDelta(3, next))).toBeCloseTo(0.15, 9);
    expect(angleDelta(3, next)).toBeGreaterThan(0);
  });
});
