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
import { jaggedRing } from './jaggedRing';

/** How the electricity on an EMP'd tank looks (walker spike; Brendan: arcs over it and an aura, not a tint). */
export const ELECTRIC = {
  /** Arcs jumping across each tank at once. */
  arcsPerTank: 3,
  /** Points along an arc. */
  arcPoints: 9,
  /** How far an arc's kinks stray (u). */
  arcJitter: 0.09,
  /** Band width of an arc (u). */
  arcWidth: 0.035,
  /** Points round the aura. */
  auraPoints: 40,
  /** Aura height above the floor (u) and band width. */
  auraHeight: 0.45,
  auraWidth: 0.05,
  /** × the hull's half-diagonal: how far out the aura runs. */
  auraReach: 1.05,
  /** New shapes every this many seconds. */
  flicker: 0.05,
  colour: [0.55, 0.85, 1],
  auraAlpha: 0.55,
  /** Most tanks drawn electrified at once. */
  maxTanks: 8,
} as const;

/** A disabled tank this frame, as drawn. */
export interface ElectrifiedTank {
  readonly id: EntityId;
  readonly transform: Transform;
  /** Hull length and width (u). */
  readonly length: number;
  readonly width: number;
}

interface Shapes {
  /** Local space: x right, z forward, y up; re-rolled every `flicker`. */
  arcs: Point3[][];
  aura: Point3[];
  sinceFlicker: number;
}

/**
 * Electricity on tanks an EMP knocked out (walker spike): a few short jagged
 * arcs jumping between points over the hull, and a flickering jagged ring
 * round it, all additive so they bloom. Pooled ribbons; the shapes are
 * re-rolled every `flicker` s and follow the drawn tank every frame.
 * Cosmetic randomness (`Math.random`, T-150).
 */
export class ElectricArcs {
  private readonly arcs: Mesh[] = [];
  private readonly auras: Mesh[] = [];
  private readonly shapes = new Map<EntityId, Shapes>();

  constructor(scene: Scene) {
    const material = new StandardMaterial('electric-arc-mat', scene);
    material.emissiveColor = new Color3(...ELECTRIC.colour);
    material.disableLighting = true;
    material.backFaceCulling = false;
    material.alphaMode = Constants.ALPHA_ADD;
    const auraMaterial = material.clone('electric-aura-mat');
    auraMaterial.alpha = ELECTRIC.auraAlpha;
    for (let i = 0; i < ELECTRIC.maxTanks; i++) {
      for (let j = 0; j < ELECTRIC.arcsPerTank; j++) {
        this.arcs.push(band(scene, `electric-arc-${i}-${j}`, ELECTRIC.arcPoints, false, material));
      }
      this.auras.push(band(scene, `electric-aura-${i}`, ELECTRIC.auraPoints, true, auraMaterial));
    }
  }

  update(tanks: readonly ElectrifiedTank[], frameSeconds: number): void {
    const shown = tanks.slice(0, ELECTRIC.maxTanks);
    for (const id of this.shapes.keys()) {
      if (!shown.some((tank) => tank.id === id)) {
        this.shapes.delete(id);
      }
    }
    shown.forEach((tank, i) => {
      const shapes = this.shapesFor(tank, frameSeconds);
      shapes.arcs.forEach((arc, j) => {
        const mesh = this.arcs[i * ELECTRIC.arcsPerTank + j];
        if (mesh !== undefined) {
          place(mesh, arc, tank.transform, ELECTRIC.arcWidth, false);
        }
      });
      const aura = this.auras[i];
      if (aura !== undefined) {
        place(aura, shapes.aura, tank.transform, ELECTRIC.auraWidth, true);
      }
    });
    this.arcs.forEach((mesh, k) => {
      mesh.isVisible = Math.floor(k / ELECTRIC.arcsPerTank) < shown.length;
    });
    this.auras.forEach((mesh, k) => {
      mesh.isVisible = k < shown.length;
    });
  }

  private shapesFor(tank: ElectrifiedTank, frameSeconds: number): Shapes {
    let shapes = this.shapes.get(tank.id);
    if (shapes === undefined) {
      shapes = { arcs: [], aura: [], sinceFlicker: ELECTRIC.flicker };
      this.shapes.set(tank.id, shapes);
    }
    shapes.sinceFlicker += frameSeconds;
    if (shapes.sinceFlicker >= ELECTRIC.flicker) {
      shapes.sinceFlicker = 0;
      shapes.arcs = Array.from({ length: ELECTRIC.arcsPerTank }, () => randomArc(tank));
      const reach = (Math.hypot(tank.length, tank.width) / 2) * ELECTRIC.auraReach;
      shapes.aura = jaggedRing(ELECTRIC.auraPoints, reach, reach * 0.08, Math.random).map(
        ({ x, z, height }) => ({ x, z, y: ELECTRIC.auraHeight + height }),
      );
    }
    return shapes;
  }

  clear(): void {
    this.shapes.clear();
    for (const mesh of [...this.arcs, ...this.auras]) {
      mesh.isVisible = false;
    }
  }

  dispose(): void {
    for (const mesh of [...this.arcs, ...this.auras]) {
      mesh.material?.dispose();
      mesh.dispose();
    }
  }
}

/** An arc between two random points over the hull (local space). */
function randomArc(tank: ElectrifiedTank): Point3[] {
  const spot = (): Point3 => ({
    x: (Math.random() - 0.5) * tank.width * 0.9,
    y: 0.35 + Math.random() * 0.55,
    z: (Math.random() - 0.5) * tank.length * 0.9,
  });
  return jaggedLine(spot(), spot(), ELECTRIC.arcPoints, ELECTRIC.arcJitter, Math.random);
}

/** A pooled ribbon of `points` vertex pairs (closed: a loop), hidden until placed. */
function band(
  scene: Scene,
  name: string,
  points: number,
  closed: boolean,
  material: StandardMaterial,
): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = new Array<number>(points * 2 * 3).fill(0);
  const indices: number[] = [];
  const segments = closed ? points : points - 1;
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = ((i + 1) % points) * 2;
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
 * Lays a ribbon along `points` (local to the tank) in world space: each point
 * becomes a pair of vertices `width` apart, across the line (in the ground
 * plane) for an arc, or straight up and down for the ring, so it faces the
 * high camera either way.
 */
function place(
  mesh: Mesh,
  points: readonly Point3[],
  at: Transform,
  width: number,
  ring: boolean,
): void {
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
    if (ring) {
      // Out from the tank's centre, so the band lies flat and reads from above.
      const dx = point.x - position.x;
      const dz = point.z - position.z;
      const length = Math.hypot(dx, dz) || 1;
      positions.push(
        point.x - (dx / length) * half,
        point.y,
        point.z - (dz / length) * half,
        point.x + (dx / length) * half,
        point.y,
        point.z + (dz / length) * half,
      );
      return;
    }
    const next = world[Math.min(world.length - 1, i + 1)] ?? point;
    const previous = world[Math.max(0, i - 1)] ?? point;
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const length = Math.hypot(dx, dz) || 1;
    // Across the line in the ground plane.
    const ax = (-dz / length) * half;
    const az = (dx / length) * half;
    positions.push(point.x - ax, point.y, point.z - az, point.x + ax, point.y, point.z + az);
  });
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
}
