import { describe, expect, it } from 'vitest';
import { seenSize, softRaster, type Triangle } from '../../../src/render/pictures/softRaster';

/** An upright square facing +z, `z` forward, 1 u across, in one color. */
function square(z: number, color: Triangle['color'], half = 0.5): Triangle[] {
  const a = [-half, -half, z] as const;
  const b = [half, -half, z] as const;
  const c = [half, half, z] as const;
  const d = [-half, half, z] as const;
  return [
    { corners: [a, b, c], color },
    { corners: [a, c, d], color },
  ];
}

const FRONT = { yaw: 0, pitch: 0 };
const SIZE = { width: 20, height: 10, margin: 0 };
const pixel = (picture: Uint8ClampedArray, x: number, y: number): number[] => [
  ...picture.slice((y * SIZE.width + x) * 4, (y * SIZE.width + x) * 4 + 4),
];

describe('seenSize', () => {
  it('is how big the model looks from the view, foreshortened from the side', () => {
    const face = square(0, [1, 0, 0]);
    expect(seenSize(face, FRONT).width).toBeCloseTo(1);
    expect(seenSize(face, FRONT).height).toBeCloseTo(1);
    expect(seenSize(face, { yaw: Math.PI / 3, pitch: 0 }).width).toBeCloseTo(0.5);
  });

  it('is nothing for nothing', () => {
    expect(seenSize([], FRONT)).toEqual({ width: 0, height: 0 });
  });
});

describe('softRaster', () => {
  it('fits the model to the frame, centered, clear round it', () => {
    const picture = softRaster(square(0, [1, 0, 0]), FRONT, SIZE);
    expect(pixel(picture, 10, 5)[3]).toBe(255);
    expect(pixel(picture, 5, 5)[3]).toBe(255);
    expect(pixel(picture, 3, 5)[3]).toBe(0);
  });

  it('shows the nearer face whatever order they come in', () => {
    const near = square(1, [0, 1, 0]);
    const far = square(0, [1, 0, 0]);
    for (const model of [
      [...near, ...far],
      [...far, ...near],
    ]) {
      const [red, green] = pixel(softRaster(model, FRONT, SIZE), 10, 5);
      expect(red).toBe(0);
      expect(green).toBeGreaterThan(50);
    }
  });

  it('seen from the vehicle’s right, its nose is on the right of the picture', () => {
    const nose = square(0, [1, 1, 1], 0.2).map(({ corners, color }) => ({
      corners: corners.map(([x, y]) => [0, y, x + 2] as const) as unknown as Triangle['corners'],
      color,
    }));
    const tail = square(0, [1, 0, 0], 0.2).map(({ corners, color }) => ({
      corners: corners.map(([x, y]) => [0, y, x] as const) as unknown as Triangle['corners'],
      color,
    }));
    const picture = softRaster([...nose, ...tail], { yaw: Math.PI / 2, pitch: 0 }, SIZE);
    expect(pixel(picture, 19, 5)[1]).toBeGreaterThan(0);
    expect(pixel(picture, 0, 5)).toMatchObject([expect.any(Number), 0, 0, 255]);
  });
});
