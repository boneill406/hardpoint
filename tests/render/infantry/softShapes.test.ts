import { Color3, NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { limb, rounded } from '../../../src/render/views/infantry/softShapes';

/**
 * The share of a part's vertices whose normals point away from its middle. Babylon computes the
 * normals from the winding, out of each front face, so this is the share of it seen from outside.
 */
function facesOut(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  middle: number[],
): number {
  let outward = 0;
  for (let v = 0; v < positions.length / 3; v++) {
    const away = [0, 1, 2].map((d) => (positions[v * 3 + d] ?? 0) - (middle[d] ?? 0));
    const dot = [0, 1, 2].reduce((sum, d) => sum + (away[d] ?? 0) * (normals[v * 3 + d] ?? 0), 0);
    outward += dot > 0 ? 1 : 0;
  }
  return outward / (positions.length / 3);
}

describe('parts built in code (softShapes)', () => {
  it('show their outside: front faces and normals point away from their middle (M3b)', () => {
    const scene = new Scene(new NullEngine());
    const shapes = [
      {
        mesh: rounded(
          scene,
          [
            { y: 0, halfWidth: 0.1, halfDepth: 0.08 },
            { y: 0.1, halfWidth: 0.12, halfDepth: 0.09 },
            { y: 0.2, halfWidth: 0.1, halfDepth: 0.08 },
          ],
          Color3.White(),
        ),
        middle: [0, 0.1, 0],
      },
      {
        mesh: limb(scene, [0, 0, 0], [0.3, 0.1, 0], [0.04, 0.03], Color3.White()),
        middle: [0.15, 0.05, 0],
      },
    ];
    for (const { mesh, middle } of shapes) {
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
      const normals = mesh.getVerticesData(VertexBuffer.NormalKind) ?? [];
      // Every vertex but the caps' middles, whose normals lie along the axis.
      expect(facesOut(positions, normals, middle)).toBeGreaterThan(0.9);
    }
    scene.dispose();
  });
});
