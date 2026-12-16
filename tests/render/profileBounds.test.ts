import { describe, expect, it } from 'vitest';
import { profileBounds } from '../../src/render/profileBounds';

describe('profileBounds', () => {
  it('wraps the points front to back and down to the ground, so a vehicle stands at its height', () => {
    const points = [
      { x: -1.2, y: 0.2 },
      { x: 1.7, y: 0.9 },
    ];
    const bounds = profileBounds(points);
    expect(bounds.left).toBe(-1.2);
    expect(bounds.bottom).toBe(0);
    expect(bounds.width).toBeCloseTo(2.9, 9);
    expect(bounds.height).toBeCloseTo(0.9, 9);
  });

  it('is empty for no points', () => {
    expect(profileBounds([]).width).toBe(0);
  });
});
