import { describe, expect, it } from 'vitest';
import { markOpacity, trackPoints } from '../../src/render/vfx/treadMath';
import { heatDim, heatGlow } from '../../src/render/views/tank/tankMotion';

describe('trackPoints', () => {
  it('facing +z, the right track is toward +x and the left toward −x', () => {
    const { left, right } = trackPoints({ x: 0, z: 0 }, 0, 0.65);
    expect(right.x).toBeCloseTo(0.65, 9);
    expect(left.x).toBeCloseTo(-0.65, 9);
    expect(right.z).toBeCloseTo(0, 9);
  });

  it('facing +x (heading π/2), the right track is toward −z', () => {
    const { right } = trackPoints({ x: 2, z: 3 }, Math.PI / 2, 0.5);
    expect(right.x).toBeCloseTo(2, 9);
    expect(right.z).toBeCloseTo(2.5, 9);
  });
});

describe('markOpacity', () => {
  it('holds, then fades to nothing', () => {
    expect(markOpacity(1, 0.4, 3, 4)).toBe(0.4);
    expect(markOpacity(5, 0.4, 3, 4)).toBeCloseTo(0.2, 9);
    expect(markOpacity(8, 0.4, 3, 4)).toBe(0);
  });
});

describe('heatGlow', () => {
  it('no glow cold; dull red, then orange, then yellow-hot (not white) at full heat', () => {
    expect(heatGlow(0)).toEqual([0, 0, 0]);
    const warm = heatGlow(0.35);
    expect(warm[0]).toBeGreaterThan(warm[1] * 5);
    const full = heatGlow(1);
    expect(full[0]).toBe(1);
    expect(full[1]).toBeGreaterThan(0.5);
    expect(full[2]).toBeLessThan(0.2);
  });

  it('changes smoothly: no jumps between nearby heats, and it only brightens as heat rises', () => {
    let last = heatGlow(0);
    for (let step = 1; step <= 1000; step++) {
      const now = heatGlow(step / 1000);
      for (let channel = 0; channel < 3; channel++) {
        expect(Math.abs((now[channel] ?? 0) - (last[channel] ?? 0))).toBeLessThan(0.01);
        expect(now[channel] ?? 0).toBeGreaterThanOrEqual((last[channel] ?? 0) - 1e-12);
      }
      last = now;
    }
  });
});

describe('heatDim', () => {
  it('shows all the steel cold and a fifth at full heat', () => {
    expect(heatDim(0)).toBe(1);
    expect(heatDim(1)).toBeCloseTo(0.2, 9);
    expect(heatDim(2)).toBeCloseTo(0.2, 9);
  });
});
