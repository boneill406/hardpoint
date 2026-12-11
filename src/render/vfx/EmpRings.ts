import { Color3, Constants, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';

/** How an EMP's ring looks (walker spike): it grows from nothing to the burst's radius, fading. */
export const EMP_RING = {
  /** Seconds to grow to full size and fade out. */
  seconds: 0.45,
  /** Height above the floor (u). */
  height: 0.3,
  /** Tube thickness at radius 1 (u); it scales with the ring. */
  thickness: 0.05,
  colour: [0.45, 0.8, 1],
  pool: 4,
} as const;

interface Ring {
  readonly mesh: Mesh;
  readonly material: StandardMaterial;
  radius: number;
  age: number;
}

/**
 * Expanding rings of light for EMP bursts (walker spike): a few pooled, thin
 * additive tori, each grown from nothing to the burst's radius as it fades,
 * so you see exactly how far the pulse reached.
 */
export class EmpRings {
  private readonly rings: Ring[] = [];
  private next = 0;

  constructor(scene: Scene) {
    for (let i = 0; i < EMP_RING.pool; i++) {
      const mesh = MeshBuilder.CreateTorus(
        `emp-ring-${i}`,
        { diameter: 2, thickness: EMP_RING.thickness, tessellation: 48 },
        scene,
      );
      const material = new StandardMaterial(`emp-ring-mat-${i}`, scene);
      material.emissiveColor = new Color3(...EMP_RING.colour);
      material.disableLighting = true;
      material.alphaMode = Constants.ALPHA_ADD;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.isVisible = false;
      mesh.renderingGroupId = RENDER_GROUP.effects;
      this.rings.push({ mesh, material, radius: 0, age: EMP_RING.seconds });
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
    ring.mesh.position = toBabylonPosition(point, EMP_RING.height);
    ring.mesh.isVisible = true;
  }

  update(frameSeconds: number): void {
    for (const ring of this.rings) {
      if (ring.age >= EMP_RING.seconds) {
        ring.mesh.isVisible = false;
        continue;
      }
      ring.age += frameSeconds;
      const t = Math.min(1, ring.age / EMP_RING.seconds);
      // Fast out, easing as it reaches the edge.
      const size = Math.max(0.01, ring.radius * (1 - (1 - t) ** 3));
      ring.mesh.scaling.set(size, size, size);
      ring.material.alpha = 1 - t * t;
    }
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
