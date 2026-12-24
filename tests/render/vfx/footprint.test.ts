import { describe, expect, it } from 'vitest';
import { onFootprint } from '../../../src/render/vfx/footprint';
import { CRATE_CHUNKS, WRECK_CHUNKS } from '../../../src/render/vfx/effects';
import { WRECKS } from '../../../src/sim/defs/wrecks';

const count = (pieces: readonly { count: number }[]): number =>
  pieces.reduce((sum, piece) => sum + piece.count, 0);

describe('onFootprint', () => {
  it('facing +z, ahead is +z and to the right is +x', () => {
    const point = onFootprint({ x: 2, z: 3, heading: 0 }, 1, 0.5);
    expect(point.x).toBeCloseTo(3);
    expect(point.z).toBeCloseTo(3.5);
  });

  it('turned a quarter clockwise, ahead is +x and to the right is -z', () => {
    const point = onFootprint({ x: 0, z: 0, heading: Math.PI / 2 }, 1, 2);
    expect(point.x).toBeCloseTo(2);
    expect(point.z).toBeCloseTo(-1);
  });

  it('keeps a point at its distance from the center however the wreck lies', () => {
    for (const heading of [0.3, 1.7, -2.4]) {
      const point = onFootprint({ x: 0, z: 0, heading }, 0.6, 0.8);
      expect(Math.hypot(point.x, point.z)).toBeCloseTo(1);
    }
  });
});

describe('wreck debris', () => {
  it('the pool holds every standing wreck shot apart at once', () => {
    expect(count(WRECK_CHUNKS.pieces) * WRECKS.most).toBeLessThanOrEqual(WRECK_CHUNKS.pool);
  });

  it('flies less far and bounces less than a crate', () => {
    expect(WRECK_CHUNKS.physics.restitution).toBeLessThan(CRATE_CHUNKS.physics.restitution);
    const farthest = (def: typeof CRATE_CHUNKS): number =>
      Math.max(...def.pieces.map((piece) => piece.out[1]));
    expect(farthest(WRECK_CHUNKS)).toBeLessThan(farthest(CRATE_CHUNKS));
  });

  it('is charred: every tone darker than the lightest crate wood', () => {
    for (const [r, g, b] of WRECK_CHUNKS.colors) {
      expect(Math.max(r, g, b)).toBeLessThan(0.4);
    }
  });
});
