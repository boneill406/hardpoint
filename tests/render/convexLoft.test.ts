import { describe, expect, it } from 'vitest';
import { convexLoft, type Point3 } from '../../src/render/views/tank/convexLoft';

const SQUARE: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const at = (height: number, size = 1): Point3[] =>
  SQUARE.map(([x, z]): Point3 => [x * size, height, z * size]);

/** For each triangle: how far its normal points away from `middle` (positive = outward). */
function facing(mesh: ReturnType<typeof convexLoft>, middle: Point3): number[] {
  const result: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 9) {
    let sum = 0;
    for (let axis = 0; axis < 3; axis++) {
      sum +=
        (mesh.normals[i + axis] ?? 0) * ((mesh.positions[i + axis] ?? 0) - (middle[axis] ?? 0));
    }
    result.push(sum);
  }
  return result;
}

describe('convexLoft', () => {
  it('closes the solid: two triangles per side of a box', () => {
    expect(convexLoft(at(0), at(1)).indices).toHaveLength(6 * 2 * 3);
  });

  it('faces every triangle outward, whichever way round the outline is listed', () => {
    const turned = (points: Point3[]): Point3[] => [...points].reverse();
    for (const mesh of [
      convexLoft(at(0), at(1, 0.6)),
      convexLoft(turned(at(0)), turned(at(1, 0.6))),
    ]) {
      for (const outward of facing(mesh, [0, 0.5, 0])) {
        expect(outward).toBeGreaterThan(0);
      }
    }
  });

  it('rejects outlines that do not match', () => {
    expect(() => convexLoft(at(0), at(1).slice(1))).toThrow(RangeError);
  });
});
