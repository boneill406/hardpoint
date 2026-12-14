import { Color3, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { RENDER_GROUP } from '../renderGroups';
import { CRATE_CHUNKS } from './effects';
import { casingOpacity, settleEase, stepCasing, type CasingState } from './casingMotion';

interface Chunk {
  readonly mesh: Mesh;
  state: CasingState;
  readonly spinAxis: Vector3;
  spin: number;
  age: number;
  /** Rest height: half its thickness, lying flat. */
  rest: number;
  settle: { readonly from: Quaternion; readonly to: Quaternion; t: number } | undefined;
}

type SizeRange = readonly [number, number];

/**
 * A crate breaking apart (M6-4, plan D14): pooled planks and splinters thrown
 * out and up from the crate, tumbling, bouncing once, then easing over 0.2 s
 * into lying flat (like casings, so a long board never sinks into the floor),
 * lying a moment and fading (Brendan, 2026-12-13: cubes looked like tiny
 * crates). Each piece is a unit box scaled to its size, in one of three wood
 * tones. Same flight math as casings (`stepCasing`). Render-only, not collidable.
 */
export class CrateChunks {
  private readonly chunks: Chunk[];
  private next = 0;
  private readonly random = Math.random;

  constructor(scene: Scene) {
    const materials = CRATE_CHUNKS.colors.map((color, i) => {
      const material = new StandardMaterial(`crate-chunk-mat-${i}`, scene);
      material.diffuseColor = new Color3(...color);
      material.specularColor = Color3.Black();
      return material;
    });
    this.chunks = Array.from({ length: CRATE_CHUNKS.pool }, (_, i): Chunk => {
      const mesh = MeshBuilder.CreateBox(`crate-chunk-${i}`, { size: 1 }, scene);
      mesh.material = materials[i % materials.length] ?? null;
      mesh.isPickable = false;
      mesh.rotationQuaternion = Quaternion.Identity();
      // Effects group: drawn after tanks, so a piece flying over a tank never counts as cover for its silhouette.
      mesh.renderingGroupId = RENDER_GROUP.effects;
      mesh.setEnabled(false);
      return {
        mesh,
        state: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bounces: 0, resting: true },
        spinAxis: new Vector3(1, 0, 0),
        spin: 0,
        age: Number.POSITIVE_INFINITY,
        rest: 0.02,
        settle: undefined,
      };
    });
  }

  /** A crate of `width` × `depth` × `height` centered at Babylon (`x`, `z`) breaks. */
  burst(x: number, z: number, width: number, depth: number, height: number): void {
    const { planks, splinters } = CRATE_CHUNKS;
    for (let i = 0; i < planks.count + splinters.count; i++) {
      const piece = i < planks.count ? planks : splinters;
      this.throwPiece(x, z, width, depth, height, piece);
    }
  }

  update(frameSeconds: number): void {
    for (const chunk of this.chunks) {
      if (chunk.mesh.isEnabled()) {
        this.updateChunk(chunk, frameSeconds);
      }
    }
  }

  clear(): void {
    for (const chunk of this.chunks) {
      chunk.mesh.setEnabled(false);
    }
  }

  dispose(): void {
    for (const chunk of this.chunks) {
      chunk.mesh.dispose();
    }
  }

  private throwPiece(
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    piece: { readonly length: SizeRange; readonly width: SizeRange; readonly thickness: SizeRange },
  ): void {
    const chunk = this.chunks[this.next];
    if (chunk === undefined) {
      return;
    }
    this.next = (this.next + 1) % this.chunks.length;
    const thickness = this.between(piece.thickness);
    // A unit box: local x is the board's length, y its thickness, z its width.
    chunk.mesh.scaling.set(this.between(piece.length), thickness, this.between(piece.width));
    chunk.rest = thickness / 2;
    const angle = this.random() * Math.PI * 2;
    const out = this.between(CRATE_CHUNKS.out);
    chunk.state = {
      x: x + (this.random() - 0.5) * width * 0.6,
      y: height * (0.3 + 0.5 * this.random()),
      z: z + (this.random() - 0.5) * depth * 0.6,
      vx: Math.sin(angle) * out,
      vy: this.between(CRATE_CHUNKS.up),
      vz: Math.cos(angle) * out,
      bounces: 0,
      resting: false,
    };
    chunk.mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(
      this.random() * Math.PI * 2,
      (this.random() - 0.5) * Math.PI,
      (this.random() - 0.5) * Math.PI,
    );
    chunk.spinAxis.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
    chunk.spin = CRATE_CHUNKS.spin * (0.5 + this.random());
    chunk.age = 0;
    chunk.settle = undefined;
    chunk.mesh.visibility = 1;
    chunk.mesh.setEnabled(true);
  }

  private updateChunk(chunk: Chunk, frameSeconds: number): void {
    chunk.age += frameSeconds;
    const before = chunk.state;
    chunk.state = stepCasing(before, frameSeconds, {
      ...CRATE_CHUNKS.physics,
      restHeight: chunk.rest,
    });
    const { mesh, state } = chunk;
    mesh.position.set(state.x, state.y, state.z);
    if (state.bounces > before.bounces) {
      chunk.spin *= 0.4;
    }
    const rotation = mesh.rotationQuaternion ?? Quaternion.Identity();
    if (state.resting && !before.resting) {
      chunk.settle = { from: rotation.clone(), to: lyingFlat(rotation), t: 0 };
    }
    if (chunk.settle !== undefined) {
      chunk.settle.t = Math.min(1, chunk.settle.t + frameSeconds / CRATE_CHUNKS.settle);
      mesh.rotationQuaternion = Quaternion.Slerp(
        chunk.settle.from,
        chunk.settle.to,
        settleEase(chunk.settle.t),
      );
    } else {
      const turn = Quaternion.RotationAxis(chunk.spinAxis, chunk.spin * frameSeconds);
      mesh.rotationQuaternion = turn.multiply(rotation);
    }
    mesh.visibility = casingOpacity(chunk.age, CRATE_CHUNKS.lie, CRATE_CHUNKS.fade);
    if (mesh.visibility === 0) {
      mesh.setEnabled(false);
    }
  }

  private between([low, high]: SizeRange): number {
    return low + this.random() * (high - low);
  }
}

/**
 * Lying flat on the floor, its length along the way it points now (flattened),
 * so settling turns it the least. A board landing on end points along +x.
 */
function lyingFlat(rotation: Quaternion): Quaternion {
  const along = Vector3.Right().rotateByQuaternionToRef(rotation, new Vector3());
  const flat = Math.hypot(along.x, along.z) < 1e-6 ? 0 : Math.atan2(-along.z, along.x);
  return Quaternion.RotationYawPitchRoll(flat, 0, 0);
}
