import { describe, expect, it } from 'vitest';
import { flameSpots } from '../../src/render/vfx/tankFire';
import { Vec2 } from '../../src/sim/core/Vec2';

describe('flameSpots', () => {
  const tank = { position: new Vec2(5, 5), heading: Math.PI / 2, length: 2.9, width: 1.8 };

  it('starts flames all over the hull, turned with it, and never outside it', () => {
    let step = 0;
    const random = (): number => (step++ * 0.37) % 1;
    const spots = Array.from({ length: 60 }, () => flameSpots(tank, random)).flat();
    const along = spots.map(({ position }) => Math.abs(position.x - 5)); // facing +x
    const across = spots.map(({ position }) => Math.abs(position.z - 5));
    expect(Math.max(...along)).toBeLessThanOrEqual(2.9 / 2);
    expect(Math.max(...along)).toBeGreaterThan(0.9); // past the turret, onto both ends
    expect(Math.max(...across)).toBeLessThanOrEqual(1.8 / 2);
  });
});
