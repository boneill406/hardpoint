import { Mesh, VertexBuffer, VertexData } from '@babylonjs/core';
import type { Scene, StandardMaterial } from '@babylonjs/core';
import { RENDER_GROUP } from '../renderGroups';
import type { Point3 } from './jaggedLine';

/**
 * A pooled, open ribbon of `points` vertex pairs (walker spike: electric arcs
 * and EMP bolts), hidden until laid. Updated in place every frame, so no
 * geometry is made per effect.
 */
export function createRibbon(
  scene: Scene,
  name: string,
  points: number,
  material: StandardMaterial,
): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = new Array<number>(points * 2 * 3).fill(0);
  const indices: number[] = [];
  for (let i = 0; i < points - 1; i++) {
    const a = i * 2;
    const b = (i + 1) * 2;
    indices.push(a, a + 1, b + 1, a, b + 1, b);
  }
  data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = RENDER_GROUP.effects;
  return mesh;
}

/**
 * Lays a ribbon along `points` (Babylon world space, y up; as many as it was
 * made with): each point becomes a pair of vertices `width` apart, across the
 * line in the ground plane, so it faces the high camera.
 */
export function layRibbon(mesh: Mesh, points: readonly Point3[], width: number): void {
  const half = width / 2;
  const positions: number[] = [];
  points.forEach((point, i) => {
    const next = points[Math.min(points.length - 1, i + 1)] ?? point;
    const previous = points[Math.max(0, i - 1)] ?? point;
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const length = Math.hypot(dx, dz) || 1;
    const ax = (-dz / length) * half;
    const az = (dx / length) * half;
    positions.push(point.x - ax, point.y, point.z - az, point.x + ax, point.y, point.z + az);
  });
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
}
