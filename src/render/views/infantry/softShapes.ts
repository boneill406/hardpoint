import { Mesh, Quaternion, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import type { Color3, Scene } from '@babylonjs/core';

/** x (right), y (up), z (forward). */
export type Place = readonly [number, number, number];

/** One slice of a rounded shape: an oval `y` up, its middle at (x, z). */
export interface Slice {
  readonly y: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly x?: number;
  readonly z?: number;
}

const SIDES = 12;
/** How much the cloth varies, lighter and darker, so a uniform isn't one flat color. */
const MOTTLE = 0.09;

/**
 * A smooth solid through a stack of ovals, bottom to top, closed at both ends:
 * bodies, heads, boots. Colored by vertex, so a whole soldier is one material.
 */
export function rounded(scene: Scene, slices: readonly Slice[], color: Color3, mottle = 0): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const { y, halfWidth, halfDepth, x = 0, z = 0 } of slices) {
    for (let side = 0; side < SIDES; side++) {
      const angle = (2 * Math.PI * side) / SIDES;
      positions.push(x + Math.cos(angle) * halfWidth, y, z + Math.sin(angle) * halfDepth);
    }
  }
  for (let ring = 0; ring < slices.length - 1; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * SIDES + side;
      const b = ring * SIDES + ((side + 1) % SIDES);
      indices.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  }
  cap(positions, indices, slices, 0);
  cap(positions, indices, slices, slices.length - 1);
  return finish(scene, positions, indices, color, mottle);
}

/** Closes one end with a fan round a point in its middle. */
function cap(positions: number[], indices: number[], slices: readonly Slice[], ring: number): void {
  const slice = slices[ring];
  if (slice === undefined) {
    return;
  }
  const middle = positions.length / 3;
  positions.push(slice.x ?? 0, slice.y, slice.z ?? 0);
  for (let side = 0; side < SIDES; side++) {
    const a = ring * SIDES + side;
    const b = ring * SIDES + ((side + 1) % SIDES);
    indices.push(middle, ...(ring === 0 ? [a, b] : [b, a]));
  }
}

/** A tapered limb from one joint to the next, rounded off at both. */
export function limb(
  scene: Scene,
  from: Place,
  to: Place,
  radii: readonly [number, number],
  color: Color3,
  mottle = 0,
): Mesh {
  const start = Vector3.FromArray([...from]);
  const along = Vector3.FromArray([...to]).subtract(start);
  const length = along.length();
  const [r0, r1] = radii;
  const oval = (y: number, r: number): Slice => ({ y, halfWidth: r, halfDepth: r });
  const mesh = rounded(
    scene,
    [
      oval(-r0 * 0.9, r0 * 0.4),
      oval(-r0 * 0.5, r0 * 0.85),
      oval(0, r0),
      oval(length, r1),
      oval(length + r1 * 0.5, r1 * 0.85),
      oval(length + r1 * 0.9, r1 * 0.4),
    ],
    color,
    mottle,
  );
  const turn = new Quaternion();
  Quaternion.FromUnitVectorsToRef(Vector3.Up(), along.normalizeToNew(), turn);
  mesh.rotationQuaternion = turn;
  mesh.position = start;
  mesh.bakeCurrentTransformIntoVertices();
  return mesh;
}

function finish(
  scene: Scene,
  positions: number[],
  indices: number[],
  color: Color3,
  mottle: number,
): Mesh {
  // The rings above wind each triangle counterclockwise seen from outside; Babylon's front
  // faces are clockwise. Turned round here, a part shows its outside: before (until soldier
  // models M3b) every part was drawn inside out, its far inner wall lit by inward normals,
  // which looks right alone but lets whatever it wraps (the model's helmet) show through.
  for (let i = 0; i < indices.length; i += 3) {
    const second = indices[i + 1] ?? 0;
    indices[i + 1] = indices[i + 2] ?? 0;
    indices[i + 2] = second;
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  const mesh = new Mesh('soldier-part', scene);
  data.applyToMesh(mesh);
  paint(mesh, color, mottle);
  return mesh;
}

/** One color for a whole part, or blotches of it. Every part needs colors, or they can't be merged. */
export function paint(mesh: Mesh, color: Color3, mottle = 0): Mesh {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x = 0, y = 0, z = 0] = positions.slice(i, i + 3);
    // Two waves out of step: blotches, the same on every soldier.
    const wave = Math.sin(x * 41 + y * 23) + Math.sin(z * 37 - y * 31 + 1.7);
    const shade = 1 + MOTTLE * mottle * wave;
    colors.push(color.r * shade, color.g * shade, color.b * shade, 1);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  return mesh;
}
