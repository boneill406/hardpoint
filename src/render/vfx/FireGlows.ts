import { Color3, Constants, Matrix, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene, Texture } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { FIRE_GLOW } from './effects';

/** A napalm patch as drawn this frame. */
export interface DrawnPatch {
  readonly position: Vec2;
  readonly radius: number;
  /** 1 just lit … 0 burnt out (`Hazard.strength`). */
  readonly strength: number;
}

/**
 * The glow on the floor under burning napalm (walker spike): a soft orange
 * disc per patch, brighter the fresher it is, drawn as GPU thin instances of
 * one mesh (one draw call for every patch), rebuilt each frame from the
 * patches the sim has. Additive, so overlapping patches burn brighter. The
 * flames themselves are `Scatter` particles.
 */
export class FireGlows {
  private readonly mesh: Mesh;
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array;

  constructor(scene: Scene, texture: Texture) {
    this.mesh = MeshBuilder.CreateGround('fire-glows', { width: 1, height: 1 }, scene);
    const material = new StandardMaterial('fire-glow-mat', scene);
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.emissiveColor = Color3.FromArray(FIRE_GLOW.colour);
    material.opacityTexture = texture;
    material.disableLighting = true;
    material.alphaMode = Constants.ALPHA_ADD;
    material.alpha = 0.999;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.hasVertexAlpha = true;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.renderingGroupId = RENDER_GROUP.arena;
    this.matrices = new Float32Array(FIRE_GLOW.capacity * 16);
    this.colours = new Float32Array(FIRE_GLOW.capacity * 4);
    this.park(0);
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer('color', this.colours, 4, false);
  }

  update(patches: readonly DrawnPatch[]): void {
    const count = Math.min(patches.length, FIRE_GLOW.capacity);
    for (let i = 0; i < count; i++) {
      const patch = patches[i];
      if (patch === undefined) {
        continue;
      }
      const size = patch.radius * 2 * FIRE_GLOW.sizeScale;
      const at = toBabylonPosition(patch.position, FIRE_GLOW.height + i * 1e-4);
      Matrix.Scaling(size, 1, size)
        .multiply(Matrix.Translation(at.x, at.y, at.z))
        .copyToArray(this.matrices, i * 16);
      this.colours.set([1, 1, 1, FIRE_GLOW.opacity * Math.sqrt(patch.strength)], i * 4);
    }
    this.park(count);
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('color');
  }

  clear(): void {
    this.update([]);
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }

  /** Hides every glow from `from` on (below the floor, transparent). */
  private park(from: number): void {
    const hidden = Matrix.Translation(0, -100, 0);
    for (let i = from; i < FIRE_GLOW.capacity; i++) {
      hidden.copyToArray(this.matrices, i * 16);
      this.colours[i * 4 + 3] = 0;
    }
  }
}
