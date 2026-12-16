/** x (right), y (up), z (forward). */
export type Point3 = readonly [number, number, number];

export interface LoftMesh {
  readonly positions: number[];
  readonly normals: number[];
  readonly indices: number[];
}

/**
 * A solid between two convex outlines with the same number of points: both
 * ends filled, and a flat face between each pair of neighboring points. Every
 * triangle gets its own corners, so edges stay hard, like the tanks' boxes.
 *
 * Triangles are turned to face away from the middle, so an outline can be
 * listed either way round. Babylon's convention: (a − b) × (c − b) points out.
 */
export function convexLoft(from: readonly Point3[], to: readonly Point3[]): LoftMesh {
  if (from.length !== to.length || from.length < 3) {
    throw new RangeError('A loft needs two outlines of the same 3 or more points');
  }
  const middle = average([...from, ...to]);
  const mesh: LoftMesh = { positions: [], normals: [], indices: [] };
  for (const outline of [from, to]) {
    for (let i = 1; i < outline.length - 1; i++) {
      addTriangle(mesh, middle, at(outline, 0), at(outline, i), at(outline, i + 1));
    }
  }
  for (let i = 0; i < from.length; i++) {
    const next = (i + 1) % from.length;
    addTriangle(mesh, middle, at(from, i), at(from, next), at(to, next));
    addTriangle(mesh, middle, at(from, i), at(to, next), at(to, i));
  }
  return mesh;
}

function addTriangle(mesh: LoftMesh, middle: Point3, a: Point3, b: Point3, c: Point3): void {
  const normal = cross(minus(a, b), minus(c, b));
  const size = Math.hypot(...normal);
  if (size < 1e-9) {
    return; // two corners in one place: a pointed end
  }
  const outward = dot(normal, minus(a, middle)) >= 0;
  const sign = (outward ? 1 : -1) / size;
  for (const corner of outward ? [a, b, c] : [c, b, a]) {
    mesh.indices.push(mesh.positions.length / 3);
    mesh.positions.push(...corner);
    mesh.normals.push(normal[0] * sign, normal[1] * sign, normal[2] * sign);
  }
}

function at(points: readonly Point3[], index: number): Point3 {
  const point = points[index];
  if (point === undefined) {
    throw new RangeError(`No point ${index}`);
  }
  return point;
}

function average(points: readonly Point3[]): Point3 {
  const sum = [0, 0, 0] as [number, number, number];
  for (const [x, y, z] of points) {
    sum[0] += x;
    sum[1] += y;
    sum[2] += z;
  }
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

function minus(a: Point3, b: Point3): Point3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Point3, b: Point3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Point3, b: Point3): Point3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
