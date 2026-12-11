import {
  Color3,
  Constants,
  Mesh,
  StandardMaterial,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { jaggedRing } from './jaggedRing';

/**
 * How an EMP's ring looks (walker spike; Brendan: crackly, like electricity,
 * not a plain circle): a jagged band of light that grows to the burst's
 * radius, re-jittering many times a second so it flickers like an arc.
 */
export const EMP_RING = {
  /** Seconds to grow to full size and fade out. */
  seconds: 0.55,
  /** Height above the floor (u). */
  height: 0.25,
  /** Band width (u). */
  width: 0.14,
  /** Points round the ring. */
  points: 72,
  /** How far each point strays in and out, × the radius. */
  jitter: 0.07,
  /** New jagged shape every this many seconds. */
  flicker: 0.035,
  colour: [0.55, 0.85, 1],
  pool: 4,
} as const;

interface Ring {
  readonly mesh: Mesh;
  readonly material: StandardMaterial;
  radius: number;
  age: number;
  sinceFlicker: number;
}

/**
 * Expanding rings of electricity for EMP bursts (walker spike): a few pooled
 * flat ribbons whose vertices are re-placed on a jagged circle (`jaggedRing`)
 * every `flicker` s as the ring grows and fades. Additive, so it blooms.
 */
export class EmpRings {
  private readonly rings: Ring[] = [];
  private next = 0;

  constructor(scene: Scene) {
    for (let i = 0; i < EMP_RING.pool; i++) {
      const mesh = new Mesh(`emp-ring-${i}`, scene);
      const data = new VertexData();
      data.positions = new Array<number>(EMP_RING.points * 2 * 3).fill(0);
      data.indices = ringIndices(EMP_RING.points);
      data.applyToMesh(mesh, true);
      const material = new StandardMaterial(`emp-ring-mat-${i}`, scene);
      material.emissiveColor = new Color3(...EMP_RING.colour);
      material.disableLighting = true;
      material.backFaceCulling = false;
      material.alphaMode = Constants.ALPHA_ADD;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.isVisible = false;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.renderingGroupId = RENDER_GROUP.effects;
      this.rings.push({ mesh, material, radius: 0, age: EMP_RING.seconds, sinceFlicker: 0 });
    }
  }

  add(point: Vec2, radius: number): void {
    const ring = this.rings[this.next];
    this.next = (this.next + 1) % this.rings.length;
    if (ring === undefined) {
      return;
    }
    ring.radius = radius;
    ring.age = 0;
    ring.sinceFlicker = EMP_RING.flicker;
    ring.mesh.position = toBabylonPosition(point, EMP_RING.height);
    ring.mesh.isVisible = true;
  }

  /** The rings growing now: where each is and how big, for sparks along them. */
  active(): { readonly mesh: Mesh; readonly size: number }[] {
    return this.rings
      .filter((ring) => ring.age < EMP_RING.seconds)
      .map((ring) => ({ mesh: ring.mesh, size: this.sizeOf(ring) }));
  }

  update(frameSeconds: number): void {
    for (const ring of this.rings) {
      if (ring.age >= EMP_RING.seconds) {
        ring.mesh.isVisible = false;
        continue;
      }
      ring.age += frameSeconds;
      ring.sinceFlicker += frameSeconds;
      const t = Math.min(1, ring.age / EMP_RING.seconds);
      ring.material.alpha = 1 - t * t;
      if (ring.sinceFlicker >= EMP_RING.flicker) {
        ring.sinceFlicker = 0;
        this.reshape(ring);
      }
    }
  }

  private sizeOf(ring: Ring): number {
    const t = Math.min(1, ring.age / EMP_RING.seconds);
    // Fast out, easing as it reaches the edge.
    return Math.max(0.05, ring.radius * (1 - (1 - t) ** 3));
  }

  /** A new jagged band at the ring's current size (cosmetic randomness: `Math.random`). */
  private reshape(ring: Ring): void {
    const size = this.sizeOf(ring);
    const points = jaggedRing(EMP_RING.points, size, EMP_RING.jitter * size, Math.random);
    const half = EMP_RING.width / 2;
    const positions: number[] = [];
    for (const { x, z, height } of points) {
      const length = Math.hypot(x, z) || 1;
      const [ux, uz] = [x / length, z / length];
      positions.push(x - ux * half, height, z - uz * half, x + ux * half, height, z + uz * half);
    }
    ring.mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  }

  clear(): void {
    for (const ring of this.rings) {
      ring.age = EMP_RING.seconds;
      ring.mesh.isVisible = false;
    }
  }

  dispose(): void {
    for (const ring of this.rings) {
      ring.material.dispose();
      ring.mesh.dispose();
    }
  }
}

/** Two triangles per segment of a closed band of `points` inner/outer vertex pairs. */
function ringIndices(points: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < points; i++) {
    const a = i * 2;
    const b = ((i + 1) % points) * 2;
    indices.push(a, a + 1, b + 1, a, b + 1, b);
  }
  return indices;
}
