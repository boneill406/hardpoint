import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/sim/core/Rng';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { NavGrid } from '../../../src/sim/ai/NavGrid';
import type { BoxDef } from '../../../src/sim/arena/ArenaDef';
import { SightFan } from '../../../src/render/fog/SightFan';

const BOUNDS = { minX: -20, maxX: 20, minZ: -15, maxZ: 15 };
const box = (x: number, z: number, width = 2, depth = 2, heading = 0): BoxDef => ({
  center: new Vec2(x, z),
  width,
  depth,
  heading,
});

describe('SightFan', () => {
  it('sees the whole floor when nothing stands on it, and nothing past its edge', () => {
    const fan = new SightFan(new Vec2(3, -4), [], BOUNDS);
    for (const [x, z] of [
      [-19.9, 14.9],
      [19.9, -14.9],
      [3, -4],
      [0, 0],
    ] as const) {
      expect(fan.sees(new Vec2(x, z))).toBe(true);
    }
    expect(fan.sees(new Vec2(21, 0))).toBe(false);
  });

  it('cannot see behind a crate, but sees in front of it and past its sides', () => {
    const fan = new SightFan(Vec2.ZERO, [box(0, 5)], BOUNDS);
    expect(fan.sees(new Vec2(0, 3))).toBe(true);
    expect(fan.sees(new Vec2(0, 8))).toBe(false);
    expect(fan.sees(new Vec2(0, 14))).toBe(false);
    // Its near corners are at (±1, 4), so the shadow is 2 u wide each side at z = 8.
    expect(fan.sees(new Vec2(1.9, 8))).toBe(false);
    expect(fan.sees(new Vec2(2.1, 8))).toBe(true);
  });

  it('sees through a gap between two crates', () => {
    const fan = new SightFan(Vec2.ZERO, [box(-2, 5), box(2, 5)], BOUNDS);
    expect(fan.sees(new Vec2(0, 12))).toBe(true);
    expect(fan.sees(new Vec2(3, 8))).toBe(false);
  });

  it('takes a wreck as it stands: turned 45°, its corner hides more', () => {
    const point = new Vec2(2.1, 8);
    expect(new SightFan(Vec2.ZERO, [box(0, 5)], BOUNDS).sees(point)).toBe(true);
    const turned = box(0, 5, 2, 2, Math.PI / 4);
    expect(new SightFan(Vec2.ZERO, [turned], BOUNDS).sees(point)).toBe(false);
  });

  it('agrees with a straight line past every box, all round, in cluttered arenas', () => {
    const rng = new Rng(7);
    const within = (half: number): number => (rng.next() * 2 - 1) * half;
    let checked = 0;
    for (let arena = 0; arena < 20; arena++) {
      const cover = Array.from({ length: 25 }, () =>
        box(within(18), within(13), 1.5, 1.5 + rng.next() * 3, within(Math.PI)),
      );
      const grid = new NavGrid(BOUNDS, cover, { cellSize: 1, clearance: 0 });
      const eye = new Vec2(within(19), within(14));
      if (!grid.hasRoom(eye, 0.2)) {
        continue;
      }
      const fan = new SightFan(eye, cover, BOUNDS);
      for (let i = 0; i < 200; i++) {
        const point = new Vec2(within(19), within(14));
        // The grid's line keeps 0.1 u off cover: a line it calls clear must be seen.
        if (grid.clearLine(eye, point)) {
          expect(fan.sees(point)).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('sees nothing a line through the middle of a box would cross', () => {
    const rng = new Rng(11);
    for (let i = 0; i < 300; i++) {
      const at = new Vec2(rng.next() * 20 - 10, rng.next() * 14 - 7);
      const away = Vec2.fromHeading(rng.next() * Math.PI * 2);
      const eye = at.add(away.scale(4));
      const fan = new SightFan(eye, [box(at.x, at.z, 1.5, 1.5, rng.next() * 6 - 3)], BOUNDS);
      expect(fan.sees(at.sub(away.scale(1.5)))).toBe(false);
    }
  });
});
