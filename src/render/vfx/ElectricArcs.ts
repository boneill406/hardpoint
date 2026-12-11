import {
  Color3,
  Constants,
  Mesh,
  StandardMaterial,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { EntityId } from '../../sim/core/Entity';
import type { Transform } from '../../sim/core/Transform';
import { RENDER_GROUP } from '../renderGroups';
import { jaggedLine, type Point3 } from './jaggedLine';

/** How the arcs on one kind of body look (walker spike). Sizes in u. */
export interface ArcLook {
  /** Arcs jumping across it at once. */
  readonly arcs: number;
  /** Height band the arcs' ends sit in. */
  readonly low: number;
  readonly high: number;
  /** How far an arc's kinks stray. */
  readonly jitter: number;
  /** Ribbon width. */
  readonly width: number;
}

/** A few bright arcs over a hull (Brendan: a little more visible than the first 0.035 u). */
const TANK_ARCS: ArcLook = { arcs: 4, low: 0.35, high: 0.9, jitter: 0.1, width: 0.055 };
/** Small arcs over a knocked-out mine (Brendan: its lamp stays dark). */
const MINE_ARCS: ArcLook = { arcs: 2, low: 0.1, high: 0.18, jitter: 0.04, width: 0.03 };

/** Electricity on EMP'd things (Brendan: arcs over the tank, not a tint; no aura). */
export const ELECTRIC = {
  tank: TANK_ARCS,
  mine: MINE_ARCS,
  /** Points along an arc. */
  arcPoints: 9,
  /** New shapes every this many seconds. */
  flicker: 0.05,
  colour: [0.6, 0.9, 1],
  /** Most bodies drawn electrified at once, and most arcs on one. */
  maxBodies: 16,
  maxArcs: 4,
} as const;

/** Something an EMP has knocked out this frame, as drawn (a tank or a mine). */
export interface ElectrifiedBody {
  readonly id: EntityId;
  readonly transform: Transform;
  /** Footprint (u): along its heading and across. */
  readonly length: number;
  readonly width: number;
  readonly look: ArcLook;
}

interface Shapes {
  /** Local space: x right, z forward, y up; re-rolled every `flicker`. */
  arcs: Point3[][];
  sinceFlicker: number;
}

/**
 * Electricity on tanks and mines an EMP knocked out (walker spike): a few
 * short jagged arcs jumping between points over the body, additive so they
 * bloom. Pooled ribbons; the shapes are re-rolled every `flicker` s and follow
 * the drawn body every frame. Cosmetic randomness (`Math.random`, T-150).
 */
export class ElectricArcs {
  private readonly arcs: Mesh[] = [];
  private readonly material: StandardMaterial;
  private readonly shapes = new Map<EntityId, Shapes>();

  constructor(scene: Scene) {
    this.material = new StandardMaterial('electric-arc-mat', scene);
    this.material.emissiveColor = new Color3(...ELECTRIC.colour);
    this.material.disableLighting = true;
    this.material.backFaceCulling = false;
    this.material.alphaMode = Constants.ALPHA_ADD;
    for (let i = 0; i < ELECTRIC.maxBodies * ELECTRIC.maxArcs; i++) {
      this.arcs.push(band(scene, `electric-arc-${i}`, ELECTRIC.arcPoints, this.material));
    }
  }

  update(bodies: readonly ElectrifiedBody[], frameSeconds: number): void {
    const shown = bodies.slice(0, ELECTRIC.maxBodies);
    for (const id of this.shapes.keys()) {
      if (!shown.some((body) => body.id === id)) {
        this.shapes.delete(id);
      }
    }
    for (const mesh of this.arcs) {
      mesh.isVisible = false;
    }
    shown.forEach((body, i) => {
      const shapes = this.shapesFor(body, frameSeconds);
      shapes.arcs.slice(0, ELECTRIC.maxArcs).forEach((arc, j) => {
        const mesh = this.arcs[i * ELECTRIC.maxArcs + j];
        if (mesh !== undefined) {
          place(mesh, arc, body.transform, body.look.width);
          mesh.isVisible = true;
        }
      });
    });
  }

  private shapesFor(body: ElectrifiedBody, frameSeconds: number): Shapes {
    let shapes = this.shapes.get(body.id);
    if (shapes === undefined) {
      shapes = { arcs: [], sinceFlicker: ELECTRIC.flicker };
      this.shapes.set(body.id, shapes);
    }
    shapes.sinceFlicker += frameSeconds;
    if (shapes.sinceFlicker >= ELECTRIC.flicker) {
      shapes.sinceFlicker = 0;
      shapes.arcs = Array.from({ length: body.look.arcs }, () => randomArc(body));
    }
    return shapes;
  }

  clear(): void {
    this.shapes.clear();
    for (const mesh of this.arcs) {
      mesh.isVisible = false;
    }
  }

  dispose(): void {
    for (const mesh of this.arcs) {
      mesh.dispose();
    }
    this.material.dispose();
  }
}

/** An arc between two random points over the body (local space). */
function randomArc(body: ElectrifiedBody): Point3[] {
  const { low, high, jitter } = body.look;
  const spot = (): Point3 => ({
    x: (Math.random() - 0.5) * body.width * 0.9,
    y: low + Math.random() * (high - low),
    z: (Math.random() - 0.5) * body.length * 0.9,
  });
  return jaggedLine(spot(), spot(), ELECTRIC.arcPoints, jitter, Math.random);
}

/** A pooled ribbon of `points` vertex pairs, hidden until placed. */
function band(scene: Scene, name: string, points: number, material: StandardMaterial): Mesh {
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
 * Lays a ribbon along `points` (local to the body) in world space: each point
 * becomes a pair of vertices `width` apart, across the line in the ground
 * plane, so it faces the high camera.
 */
function place(mesh: Mesh, points: readonly Point3[], at: Transform, width: number): void {
  const { position, heading } = at;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  // Local (x right, z forward) → world: forward = (sin, cos), right = (cos, −sin).
  const world = points.map(({ x, y, z }) => ({
    x: position.x + x * cos + z * sin,
    y,
    z: position.z - x * sin + z * cos,
  }));
  const half = width / 2;
  const positions: number[] = [];
  world.forEach((point, i) => {
    const next = world[Math.min(world.length - 1, i + 1)] ?? point;
    const previous = world[Math.max(0, i - 1)] ?? point;
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const length = Math.hypot(dx, dz) || 1;
    const ax = (-dz / length) * half;
    const az = (dx / length) * half;
    positions.push(point.x - ax, point.y, point.z - az, point.x + ax, point.y, point.z + az);
  });
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
}
