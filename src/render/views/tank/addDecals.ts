import { Color3, Ray, Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import type { Livery } from '../../../sim/vehicles/VehicleDef';
import type { Point3 } from './convexLoft';
import type { DecalSpot } from './DecalSpot';
import { DECAL_SHAPES, type DecalPoint } from './decalShapes';
import { FACTORY_MARK, PAINT_COLORS } from './paints';
import type { Palette } from './palettes';
import type { TankParts } from './TankParts';

/** How far (u) a decal stands off its plate, and each piece laid over another off that: enough not to flicker. */
const LIFT = 0.012;
const LAYER = 0.004;

/**
 * Puts the vehicle's decal, if it wears one, on each of its spots: thin flat
 * pieces like its other parts, so they merge, throw no extra textures at the
 * card and burn with the wreck. Call it once the body is built, before its
 * meshes are merged.
 */
export function addDecals(
  parts: TankParts,
  nodes: { readonly hull: TransformNode; readonly turret: TransformNode },
  spots: readonly DecalSpot[],
  livery: Livery | undefined,
  palette: Palette,
): void {
  const shape = DECAL_SHAPES[livery?.decal ?? ''];
  if (shape === undefined) {
    return;
  }
  const mark = PAINT_COLORS[livery?.paint ?? '']?.mark ?? FACTORY_MARK;
  const marked = parts.material('decal', Color3.FromHexString(mark));
  const cut = parts.material('armor', palette.armor);
  // All found before any is laid, so none lands on another.
  const plates = spots.map((spot) => ({ spot, plate: plateAt(nodes[spot.on], spot) }));
  for (const { spot, plate } of plates) {
    if (plate === undefined) {
      continue;
    }
    let layer = 0;
    shape.forEach((piece, index) => {
      // A cut lies over the mark, and a mark after a cut over that.
      layer += index > 0 && piece.cut !== shape[index - 1]?.cut ? 1 : 0;
      const outline = (height: number): Point3[] =>
        piece.points.map((point) => onPlate(plate, point, spot.size, height));
      const place = { parent: nodes[spot.on] };
      const top = LIFT + layer * LAYER;
      parts.loft('decal', outline(0), outline(top), piece.cut === true ? cut : marked, place);
    });
  }
}

/** A flat place on the model: its middle, and the ways right, up and out of it. */
interface Plate {
  readonly middle: Vector3;
  readonly right: Vector3;
  readonly up: Vector3;
  readonly out: Vector3;
}

/** The first surface of `node`'s own meshes along the spot's line, in the node's frame. */
function plateAt(node: TransformNode, spot: DecalSpot): Plate | undefined {
  const toWorld = node.computeWorldMatrix(true);
  const toNode = toWorld.clone().invert();
  const from = Vector3.TransformCoordinates(new Vector3(...spot.from), toWorld);
  const toward = Vector3.TransformNormal(new Vector3(...spot.toward), toWorld).normalize();
  const ray = new Ray(from, toward, 10);
  let nearest = Infinity;
  let plate: Plate | undefined;
  for (const mesh of node.getChildMeshes(true)) {
    mesh.computeWorldMatrix(true);
    const hit = ray.intersectsMesh(mesh, false);
    const normal = hit.hit ? hit.getNormal(true, false) : null;
    if (hit.pickedPoint === null || normal === null || hit.distance >= nearest) {
      continue;
    }
    nearest = hit.distance;
    const out = Vector3.TransformNormal(normal, toNode).normalize();
    if (Vector3.Dot(out, new Vector3(...spot.toward)) > 0) {
      out.scaleInPlace(-1);
    }
    const right = Vector3.Cross(out, new Vector3(...spot.up)).normalize();
    plate = {
      middle: Vector3.TransformCoordinates(hit.pickedPoint, toNode),
      right,
      up: Vector3.Cross(right, out),
      out,
    };
  }
  return plate;
}

function onPlate(plate: Plate, [x, y]: DecalPoint, size: number, height: number): Point3 {
  const { middle, right, up, out } = plate;
  const at = middle
    .add(right.scale(x * size))
    .addInPlace(up.scale(y * size))
    .addInPlace(out.scale(height));
  return [at.x, at.y, at.z];
}
