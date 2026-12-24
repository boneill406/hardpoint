import {
  CreateBoxVertexData,
  CreateCylinderVertexData,
  CreatePolyhedronVertexData,
  Matrix,
  Vector3,
} from '@babylonjs/core';
import type { VertexData } from '@babylonjs/core';
import { at, type Soup } from './subdivide';

type Vec3 = readonly [number, number, number];

/**
 * Adds a shape to a wreck's soup (wrecks plan W3), placed by `matrix`, each
 * vertex colored by `color` (at where it ends up), tagged `group`. Returns
 * the new vertices, for `rest` and the like.
 */
export function append(
  soup: Soup,
  data: VertexData,
  matrix: Matrix,
  color: (point: Vec3) => Vec3,
  group: number,
): number[] {
  const positions = data.positions ?? [];
  const normals = data.normals ?? [];
  const base = soup.groups.length;
  const point = new Vector3();
  const facing = new Vector3();
  const count = positions.length / 3;
  for (let v = 0; v < count; v++) {
    Vector3.TransformCoordinatesFromFloatsToRef(
      at(positions, v * 3),
      at(positions, v * 3 + 1),
      at(positions, v * 3 + 2),
      matrix,
      point,
    );
    Vector3.TransformNormalFromFloatsToRef(
      at(normals, v * 3),
      at(normals, v * 3 + 1),
      at(normals, v * 3 + 2),
      matrix,
      facing,
    );
    facing.normalize();
    soup.positions.push(point.x, point.y, point.z);
    soup.normals.push(facing.x, facing.y, facing.z);
    soup.colors.push(...color([point.x, point.y, point.z]), 1);
    soup.groups.push(group);
  }
  for (const index of data.indices ?? []) {
    soup.indices.push(base + index);
  }
  return Array.from({ length: count }, (_, v) => base + v);
}

/** A wheel, its axle along x (a road wheel standing on the floor, before `matrix`). */
export function wheelShape(diameter: number, width: number): VertexData {
  const data = CreateCylinderVertexData({ diameter, height: width, tessellation: 14 });
  return turned(data, Matrix.RotationZ(Math.PI / 2));
}

/** One track link: a plate with a cleat across it, lying flat (its length along z). */
export function linkShapes(width: number, pitch: number): readonly [VertexData, Matrix][] {
  const plate = CreateBoxVertexData({ width, height: 0.045, depth: pitch * 0.86 });
  const cleat = CreateBoxVertexData({ width: width * 0.92, height: 0.035, depth: pitch * 0.25 });
  return [
    [plate, Matrix.Translation(0, 0.0225, 0)],
    [cleat, Matrix.Translation(0, 0.062, 0)],
  ];
}

/** A torn plate, folded once along its width (`fold` rad): two halves, hinged. */
export function foldedPlate(
  size: readonly [number, number, number],
  fold: number,
): readonly [VertexData, Matrix][] {
  const [width, thick, depth] = size;
  const half = CreateBoxVertexData({ width, height: thick, depth: depth / 2 });
  return [
    [half, Matrix.Translation(0, 0, -depth / 4)],
    [half, Matrix.Translation(0, 0, depth / 4).multiply(Matrix.RotationX(fold))],
  ];
}

/** A broken-off chunk: a squashed polyhedron (`type` 0 tetra, 1 octa, 2 dodeca), flat-faced. */
export function chunkShape(type: number, size: readonly [number, number, number]): VertexData {
  const [sizeX, sizeY, sizeZ] = size;
  return CreatePolyhedronVertexData({ type, sizeX, sizeY, sizeZ, flat: true });
}

function turned(data: VertexData, matrix: Matrix): VertexData {
  data.transform(matrix);
  return data;
}
