import { describe, expect, it } from 'vitest';
import { chooseCorner, peekFrom } from '../../../src/sim/ai/Corners';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { FakeWorld, fakeVehicle } from './fakeWorld';

const CRATE = { center: new Vec2(0, 8), width: 2, depth: 2 };
const DEF = { halfWidth: 0.3, minStep: 0.6, maxStep: 1.75 };
const SEARCH = { reach: 5, minRange: 4, maxRange: 20, taken: [], spacing: 1.2 };

function scene(): {
  world: FakeWorld;
  self: ReturnType<typeof fakeVehicle>;
  target: ReturnType<typeof fakeVehicle>;
} {
  const world = new FakeWorld([CRATE]);
  const target = world.add(fakeVehicle(1, 'player', Vec2.ZERO));
  const self = world.add(fakeVehicle(2, 'insurgent', new Vec2(3, 12)));
  return { world, self, target };
}

describe('chooseCorner', () => {
  it('hides close behind cover, a short step from seeing the target', () => {
    const { world, self, target } = scene();
    const search = { ...SEARCH, center: new Vec2(0, 10) };
    const corner = chooseCorner(world, world.footGrid, self, target, DEF, search);
    const { hide, peek } = corner ?? { hide: Vec2.ZERO, peek: Vec2.ZERO };
    expect(world.footGrid.clearLine(hide, Vec2.ZERO)).toBe(false);
    expect(world.footGrid.clearLine(peek, Vec2.ZERO)).toBe(true);
    expect(hide.distanceTo(peek)).toBeLessThanOrEqual(DEF.maxStep + 0.1 + 1e-9);
    // Behind the crate and hard against it, not just somewhere in its shadow.
    expect(hide.z).toBeGreaterThan(9);
    expect(hide.z).toBeLessThan(10.6);
  });

  it('leaves a corner somebody has taken', () => {
    const { world, self, target } = scene();
    const search = { ...SEARCH, center: new Vec2(0, 10) };
    const first = chooseCorner(world, world.footGrid, self, target, DEF, search);
    const taken = [first?.hide ?? Vec2.ZERO];
    const second = chooseCorner(world, world.footGrid, self, target, DEF, { ...search, taken });
    expect(second?.hide.distanceTo(taken[0] ?? Vec2.ZERO)).toBeGreaterThanOrEqual(1.2);
  });

  it('finds nothing in the open, or in the middle of a long wall', () => {
    const { world, self, target } = scene();
    const open = { ...SEARCH, center: new Vec2(12, 12), reach: 3 };
    expect(chooseCorner(world, world.footGrid, self, target, DEF, open)).toBeUndefined();
    const wall = new FakeWorld([{ center: new Vec2(0, 8), width: 20, depth: 1 }]);
    expect(peekFrom(wall.footGrid, new Vec2(0, 9.5), Vec2.ZERO, DEF)).toBeUndefined();
  });
});
