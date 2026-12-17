import { describe, expect, it } from 'vitest';
import { chooseCorner, cornerAt, findCorners } from '../../../src/sim/ai/Corners';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { FakeWorld, fakeVehicle } from './fakeWorld';

const CRATE = { center: new Vec2(0, 8), width: 2, depth: 2 };
const DEF = { standOff: 0.3, halfWidth: 0.25, maxBack: 1.4, maxStep: 1.75 };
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
    expect(hide.distanceTo(peek)).toBeLessThan(1);
    // Flat against the back of the crate, not just somewhere in its shadow.
    expect(hide.z).toBeCloseTo(9 + DEF.standOff);
    expect(Math.abs(hide.x)).toBeLessThan(1);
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
    const middle = { ...SEARCH, center: new Vec2(0, 9), reach: 3 };
    expect(findCorners(wall.footGrid, Vec2.ZERO, DEF, middle)).toEqual([]);
  });

  it('shuffles along the wall as the target moves, and gives up once it has come round', () => {
    const { world, self, target } = scene();
    const search = { ...SEARCH, center: new Vec2(0, 10) };
    const corner = chooseCorner(world, world.footGrid, self, target, DEF, search);
    if (corner === undefined) throw new Error('No corner behind the crate');
    const side = Math.sign(corner.hide.x);
    const round = cornerAt(world.footGrid, corner.edge, new Vec2(side * 6, 0), DEF);
    expect(Math.abs(round?.hide.x ?? 9)).toBeLessThan(Math.abs(corner.hide.x));
    expect(round?.hide.z).toBeCloseTo(corner.hide.z);
    expect(cornerAt(world.footGrid, corner.edge, new Vec2(0, 20), DEF)).toBeUndefined();
  });
});
