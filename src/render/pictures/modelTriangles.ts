import { PBRMaterial, StandardMaterial, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Color3 } from '@babylonjs/core';
import { sheetColor } from './sheetColors';
import type { Point3D, Triangle } from './softRaster';

/** Textured parts (the treads' scrolling pattern) are drawn this gray. */
const TEXTURED: readonly [number, number, number] = [0.5, 0.52, 0.53];

/** A mesh's triangles where they stand in the world, in its material's color: what pictures of models are made from. */
export function modelTriangles(mesh: AbstractMesh): Triangle[] {
  // A soldier stands by his skeleton, which the graphics card would bend him to.
  mesh.skeleton?.prepare(true);
  const positions =
    mesh.skeleton === null
      ? mesh.getVerticesData(VertexBuffer.PositionKind)
      : mesh.getPositionData(true);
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
  const color = colorsOf(mesh);
  const triangles: Triangle[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [indices[i], indices[i + 1], indices[i + 2]];
    triangles.push({ corners: [corner(a), corner(b), corner(c)], color: color([a, b, c]) });
  }
  return triangles;
}

type Rgb = readonly [number, number, number];

/** What color each triangle is: the mesh's one, or its own from the texture sheet and its vertices. */
function colorsOf(mesh: AbstractMesh): (corners: readonly [number, number, number]) => Rgb {
  const base = baseColor(mesh);
  const { material } = mesh;
  const sheet = material instanceof StandardMaterial ? material.diffuseTexture : null;
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  const tints = mesh.getVerticesData(VertexBuffer.ColorKind);
  if (sheet === null || uvs === null || sheetColor(sheet, 0, 0) === undefined) {
    return () => base;
  }
  return (corners) => {
    // In the middle of the triangle.
    const mean = (values: ArrayLike<number>, size: number, offset: number): number =>
      corners.reduce((sum, index) => sum + (values[index * size + offset] ?? 0), 0) / 3;
    const [r, g, b] = sheetColor(sheet, mean(uvs, 2, 0), mean(uvs, 2, 1)) ?? base;
    return tints === null
      ? [r, g, b]
      : [r * mean(tints, 4, 0), g * mean(tints, 4, 1), b * mean(tints, 4, 2)];
  };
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
