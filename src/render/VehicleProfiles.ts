import { VertexBuffer } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Transform } from '../sim/core/Transform';
import { Vec2 } from '../sim/core/Vec2';
import { IDLE_COMMAND } from '../sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import { createVehicle } from '../sim/vehicles/VehicleFactory';
import { profileBounds, type ProfilePoint } from './profileBounds';
import type { RenderBridge } from './RenderBridge';

/** A vehicle's side-on silhouette, nose to the right, and its size in u, so all are drawn to one scale. */
export interface VehicleProfile {
  /** An image URL. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** Pixels per u: four times the size they're shown at, so they stay sharp on Retina. */
const RESOLUTION = 96;
const COLOR = '#f2e6b8';
/** Outline (px) that closes the hairline seams between neighboring triangles. */
const SEAM = 1.5;

/**
 * Pictures of vehicles for the run summary (P47). Each is made from the model
 * the game itself draws: build it once, off to the side of the game, flatten
 * its triangles as seen from its right, and fill them. So a picture can't
 * fall out of step with the model, and a new vehicle needs no drawing.
 */
export class VehicleProfiles {
  private readonly made = new Map<VehicleDef, VehicleProfile>();

  constructor(
    private readonly scene: Scene,
    private readonly bridge: RenderBridge,
  ) {}

  of(def: VehicleDef): VehicleProfile {
    let profile = this.made.get(def);
    if (profile === undefined) {
      profile = draw(this.triangles(def));
      this.made.set(def, profile);
    }
    return profile;
  }

  /** Every triangle's corners, three by three, seen from the vehicle's right: x = forward, y = up. */
  private triangles(def: VehicleDef): ProfilePoint[] {
    const transform: Transform = { position: Vec2.ZERO, heading: 0 };
    // Never added to a world: just something for the view to read.
    const vehicle = createVehicle(def, {
      transform,
      faction: 'insurgent',
      controller: { decide: () => IDLE_COMMAND },
    });
    const existing = new Set(this.scene.meshes);
    const view = this.bridge.createVehicleView(vehicle, 'profile');
    view.update(transform, { seconds: 0, alpha: 1 });
    const points: ProfilePoint[] = [];
    for (const mesh of this.scene.meshes) {
      const positions = existing.has(mesh) ? null : mesh.getVerticesData(VertexBuffer.PositionKind);
      if (positions === null || !mesh.isEnabled()) {
        continue;
      }
      const world = mesh.computeWorldMatrix(true).asArray();
      for (const index of mesh.getIndices() ?? []) {
        const [x = 0, y = 0, z = 0] = positions.slice(index * 3, index * 3 + 3);
        const at = (column: number): number =>
          x * (world[column] ?? 0) +
          y * (world[column + 4] ?? 0) +
          z * (world[column + 8] ?? 0) +
          (world[column + 12] ?? 0);
        points.push({ x: at(2), y: at(1) });
      }
    }
    view.dispose();
    return points;
  }
}

function draw(points: readonly ProfilePoint[]): VehicleProfile {
  const { left, bottom, width, height } = profileBounds(points);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * RESOLUTION);
  canvas.height = Math.ceil(height * RESOLUTION);
  const context = canvas.getContext('2d');
  if (context !== null) {
    context.fillStyle = context.strokeStyle = COLOR;
    context.lineWidth = SEAM;
    context.beginPath();
    points.forEach((point, i) => {
      const x = (point.x - left) * RESOLUTION;
      const y = canvas.height - (point.y - bottom) * RESOLUTION;
      if (i % 3 === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
      if (i % 3 === 2) {
        // One triangle at a time: filled together, opposite windings would cancel out.
        context.closePath();
        context.fill();
        context.stroke();
        context.beginPath();
      }
    });
  }
  return { src: canvas.toDataURL(), width, height };
}
