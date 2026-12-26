import { PBRMaterial, StandardMaterial, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Color3, Scene, TransformNode } from '@babylonjs/core';
import type { Transform } from '../sim/core/Transform';
import { Vec2 } from '../sim/core/Vec2';
import { IDLE_COMMAND } from '../sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import { createVehicle } from '../sim/vehicles/VehicleFactory';
import type { RenderBridge } from './RenderBridge';
import { topShade, topViewFrame, type TopPoint } from './topViewFrame';

/** A vehicle seen from above, nose up, in two pictures that share one center: its turret's pivot. */
export interface VehicleTopView {
  /** An image URL: the hull and everything on it but the turret (tracks or wheels too). */
  readonly hull: string;
  /** An image URL: the turret and its guns, barrel up; undefined for a vehicle with none. */
  readonly turret: string | undefined;
  /** Half each square picture's side (u). */
  readonly half: number;
  /** The farthest the vehicle reaches from the pivot (u), for sizing it in a circle. */
  readonly radius: number;
}

/** Pixels per u: the compass shows a tank about 40 px long; this keeps it sharp on Retina. */
const RESOLUTION = 24;
/** A light edge round the whole picture (px), so dark tracks read against a dark ground. */
const OUTLINE = 2.5;
const OUTLINE_COLOR = 'rgba(242, 230, 184, 0.9)';
/** Outline (px) that closes the hairline seams between neighboring triangles. */
const SEAM = 0.75;
/** Textured parts (the treads' scrolling pattern) are drawn this gray. */
const TEXTURED: readonly [number, number, number] = [0.5, 0.52, 0.53];
/** The darkest any channel is drawn (0..1). */
const FLOOR = 0.2;
const NAME = 'top-view';

interface Face {
  readonly corners: readonly [TopPoint, TopPoint, TopPoint];
  /** Its mean height: lower faces are drawn first. */
  readonly height: number;
  readonly color: string;
}

/**
 * Pictures of vehicles from above for the hull compass (C10): your own
 * vehicle as the game draws it, in its colors. Like `VehicleProfiles`, each
 * is made once from the game's model, built off to the side, its triangles
 * flattened (here onto the ground) and filled, lowest first.
 */
export class VehicleTopViews {
  private readonly made = new Map<VehicleDef, VehicleTopView>();

  constructor(
    private readonly scene: Scene,
    private readonly bridge: RenderBridge,
  ) {}

  of(def: VehicleDef): VehicleTopView {
    let view = this.made.get(def);
    if (view === undefined) {
      view = this.draw(def);
      this.made.set(def, view);
    }
    return view;
  }

  private draw(def: VehicleDef): VehicleTopView {
    const transform: Transform = { position: Vec2.ZERO, heading: 0 };
    // Never added to a world: just something for the view to read, in your colors.
    const vehicle = createVehicle(def, {
      transform,
      faction: 'player',
      controller: { decide: () => IDLE_COMMAND },
    });
    const meshes = new Set(this.scene.meshes);
    const nodes = new Set(this.scene.transformNodes);
    const view = this.bridge.createVehicleView(vehicle, NAME);
    view.update(transform, { seconds: 0, alpha: 1 });
    const turret = this.scene.transformNodes.find(
      (node) => !nodes.has(node) && node.name === `${NAME}-turret`,
    );
    const hullFaces: Face[] = [];
    const turretFaces: Face[] = [];
    for (const mesh of this.scene.meshes) {
      if (meshes.has(mesh) || !mesh.isEnabled() || !mesh.isVisible) {
        continue;
      }
      const onTurret = turret !== undefined && mesh.isDescendantOf(turret);
      (onTurret ? turretFaces : hullFaces).push(...faces(mesh));
    }
    const pivot = pivotOf(turret);
    view.dispose();
    const all = [...hullFaces, ...turretFaces].flatMap((face) => face.corners);
    const { half, radius } = topViewFrame(all, pivot);
    return {
      hull: paint(hullFaces, pivot, half),
      turret: turretFaces.length === 0 ? undefined : paint(turretFaces, pivot, half),
      half,
      radius,
    };
  }
}

function pivotOf(turret: TransformNode | undefined): TopPoint {
  if (turret === undefined) {
    return { x: 0, z: 0 };
  }
  const at = turret.getAbsolutePosition();
  return { x: at.x, z: at.z };
}

/** A mesh's triangles in world space, flattened onto the ground and shaded by how they face. */
function faces(mesh: AbstractMesh): Face[] {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (positions === null || indices === null) {
    return [];
  }
  const world = mesh.computeWorldMatrix(true).asArray();
  const corner = (index: number): [number, number, number] => {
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
  const base = baseColor(mesh);
  const result: Face[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = corner(indices[i] ?? 0);
    const b = corner(indices[i + 1] ?? 0);
    const c = corner(indices[i + 2] ?? 0);
    const shade = topShade(upward(a, b, c));
    const [r, g, bl] = base.map((channel) => Math.round(lift(channel * shade) * 255));
    result.push({
      corners: [
        { x: a[0], z: a[2] },
        { x: b[0], z: b[2] },
        { x: c[0], z: c[2] },
      ],
      height: (a[1] + b[1] + c[1]) / 3,
      color: `rgb(${r}, ${g}, ${bl})`,
    });
  }
  return result;
}

/** Darks raised toward gray (`FLOOR`), so dark tracks still read on the compass's dark ground. */
function lift(channel: number): number {
  return FLOOR + (1 - FLOOR) * Math.min(1, channel);
}

/** The upward part of a triangle's unit normal. */
function upward(a: readonly number[], b: readonly number[], c: readonly number[]): number {
  const [ax = 0, ay = 0, az = 0] = a;
  const ux = (b[0] ?? 0) - ax;
  const uy = (b[1] ?? 0) - ay;
  const uz = (b[2] ?? 0) - az;
  const vx = (c[0] ?? 0) - ax;
  const vy = (c[1] ?? 0) - ay;
  const vz = (c[2] ?? 0) - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  return length > 0 ? ny / length : 0;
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

/** Fills `faces` lowest first on a square `half` u from `pivot` each way, outlined in light. */
function paint(faces: readonly Face[], pivot: TopPoint, half: number): string {
  const canvas = document.createElement('canvas');
  const side = Math.max(1, Math.ceil(2 * (half + OUTLINE / RESOLUTION) * RESOLUTION));
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d');
  if (context === null) {
    return canvas.toDataURL();
  }
  const center = side / 2;
  const trace = ({ corners }: Face): void => {
    context.beginPath();
    corners.forEach(({ x, z }, i) => {
      const px = center + (x - pivot.x) * RESOLUTION;
      const py = center - (z - pivot.z) * RESOLUTION;
      if (i === 0) {
        context.moveTo(px, py);
      } else {
        context.lineTo(px, py);
      }
    });
    context.closePath();
  };
  context.lineJoin = 'round';
  context.strokeStyle = context.fillStyle = OUTLINE_COLOR;
  context.lineWidth = OUTLINE * 2;
  for (const face of faces) {
    trace(face);
    context.fill();
    context.stroke();
  }
  context.lineWidth = SEAM;
  for (const face of [...faces].sort((a, b) => a.height - b.height)) {
    trace(face);
    context.fillStyle = context.strokeStyle = face.color;
    context.fill();
    context.stroke();
  }
  return canvas.toDataURL();
}
