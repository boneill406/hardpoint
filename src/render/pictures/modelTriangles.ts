import { PBRMaterial, StandardMaterial, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Color3 } from '@babylonjs/core';
import type { Point3D, Triangle } from './softRaster';

/** Textured parts (the treads' scrolling pattern) are drawn this gray. */
const TEXTURED: readonly [number, number, number] = [0.5, 0.52, 0.53];

/** A mesh's triangles where they stand in the world, in its material's color: what pictures of models are made from. */
export function modelTriangles(mesh: AbstractMesh): Triangle[] {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (positions === null || indices === null) {
    return [];
  }
  const world = mesh.computeWorldMatrix(true).asArray();
  const corner = (index: number): Point3D => {
    const x = positions[index * 3] ?? 0;
    const y = positions[index * 3 + 1] ?? 0;
    const z = positions[index * 3 + 2] ?? 0;
    const at = (column: number): number =>
      x * (world[column] ?? 0) +
      y * (world[column + 4] ?? 0) +
      z * (world[column + 8] ?? 0) +
      (world[column + 12] ?? 0);
    return [at(0), at(1), at(2)];
  };
  const color = baseColor(mesh);
  const triangles: Triangle[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    triangles.push({
      corners: [corner(indices[i] ?? 0), corner(indices[i + 1] ?? 0), corner(indices[i + 2] ?? 0)],
      color,
    });
  }
  return triangles;
}

/** The color a mesh is drawn in, near enough: its material's own, glow added. */
function baseColor(mesh: AbstractMesh): readonly [number, number, number] {
  const { material } = mesh;
  let color: Color3 | undefined;
  let glow: Color3 | undefined;
  if (material instanceof StandardMaterial) {
    if (material.diffuseTexture !== null) {
      return TEXTURED;
    }
    color = material.diffuseColor;
    glow = material.emissiveColor;
  } else if (material instanceof PBRMaterial) {
    color = material.albedoColor;
    glow = material.emissiveColor;
  }
  const add = (channel: 'r' | 'g' | 'b'): number =>
    (color?.[channel] ?? 0.5) + (glow?.[channel] ?? 0);
  return [add('r'), add('g'), add('b')];
}
