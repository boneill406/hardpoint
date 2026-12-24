import { describe, expect, it } from 'vitest';
import { LAUNCH, launch } from '../../../src/render/ragdoll/launch';
import type { Death } from '../../../src/render/views/infantry/deaths';
import { Vec2 } from '../../../src/sim/core/Vec2';

const at = new Vec2(4, 2);
/** Dead at `at`, pushed toward +x (heading π/2). */
const death = (extra: Partial<Death>): Death => ({
  cause: 'shot',
  push: Math.PI / 2,
  seed: 7,
  ...extra,
});
const blast = (distance: number): Death =>
  death({ cause: 'blast', blast: { center: at.sub(new Vec2(distance, 0)), radius: 3 } });

describe('how a death sets a corpse moving (ragdoll plan R2)', () => {
  it('a shot knocks him back along the hit, his feet staying put', () => {
    const { kick, throw: thrown } = launch(death({}), at);
    expect(kick.x).toBeGreaterThan(LAUNCH.shot.kick * 0.8);
    expect(kick.y).toBe(0);
    expect(thrown.length()).toBe(0);
  });

  it('a shell knocks him off his feet, up and along it', () => {
    const { throw: thrown } = launch(death({ cause: 'shell' }), at);
    expect(thrown.x).toBeGreaterThan(1);
    expect(thrown.y).toBeGreaterThan(1);
  });

  it('a blast throws him harder and higher the nearer its center he was, away from it', () => {
    const near = launch(blast(0.3), at).throw;
    const middle = launch(blast(1.5), at).throw;
    const edge = launch(blast(2.95), at).throw;
    expect(near.y).toBeGreaterThan(3.2);
    expect(near.x).toBeGreaterThan(2.8);
    expect(middle.y).toBeLessThan(near.y);
    expect(middle.y).toBeGreaterThan(edge.y);
    expect(edge.length()).toBeLessThan(0.2);
    // Away from it, give or take the swerve.
    expect(near.x).toBeGreaterThan(Math.abs(near.z) * 2);
  });

  it('a blast whose center is not known throws him as one halfway out', () => {
    const unknown = launch(death({ cause: 'blast' }), at).throw;
    const halfway = launch(blast(1.5), at).throw;
    expect(unknown.y).toBeCloseTo(halfway.y, 5);
  });

  it('run down, he is carried on the way the vehicle drove and thrown up, the more the faster it went', () => {
    const slow = launch(death({ cause: 'run-over', push: 0, runBy: new Vec2(2, 0) }), at).throw;
    const fast = launch(death({ cause: 'run-over', push: 0, runBy: new Vec2(6, 0) }), at).throw;
    expect(fast.x).toBeGreaterThan(4);
    expect(fast.x).toBeGreaterThan(slow.x);
    expect(fast.y).toBeGreaterThan(slow.y);
    // Off to the side it caught him (+z).
    expect(fast.z).toBeGreaterThan(1);
  });

  it('a burning man is carried by his own run, not thrown', () => {
    const { kick, throw: thrown } = launch(death({ cause: 'burned' }), at);
    expect(kick.length() + thrown.length()).toBe(0);
  });

  it('no two land alike: each seed throws a little differently', () => {
    const throws = [1, 2, 3, 4].map((seed) => launch({ ...blast(0.5), seed }, at).throw);
    const heights = new Set(throws.map((t) => t.y.toFixed(3)));
    expect(heights.size).toBe(4);
    for (const t of throws) {
      expect(t.y).toBeGreaterThan(LAUNCH.blast.up * (5 / 6) * (1 - LAUNCH.spread.strength) - 1e-9);
    }
  });
});
