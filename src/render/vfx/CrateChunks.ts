import {
  Color3,
  Matrix,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { RENDER_GROUP } from '../renderGroups';
import { CRATE_CHUNKS, type ChunkDef } from './effects';
import { casingOpacity, settleEase, stepCasing, type CasingState } from './casingMotion';

interface Chunk {
  active: boolean;
  state: CasingState;
  /** Length (along its own x), thickness and width (u). */
  readonly size: Vector3;
  color: readonly [number, number, number];
  rotation: Quaternion;
  readonly spinAxis: Vector3;
  spin: number;
  age: number;
  /** Seconds it lies before fading (for good, P11). */
  lie: number;
  settle: { readonly from: Quaternion; readonly to: Quaternion; t: number } | undefined;
}

type Range = readonly [number, number];

/** Where an unused piece is parked (below the floor, fully transparent). */
const PARKED = Matrix.Translation(0, -100, 0);

/**
 * A crate breaking apart (M6-4, plan D14): planks, splinters and chips thrown
 * out and up from the crate, tumbling, bouncing, then easing over 0.2 s
 * into lying flat (like casings, so a long board never sinks into the floor),
 * lying a while and fading (Brendan, 2026-12-13: cubes looked like tiny
 * crates). Each piece is a unit box scaled to its size, in one of three wood
 * tones. Same flight math as casings (`stepCasing`). Render-only, not collidable.
 *
 * Drawn as GPU thin instances of one box (P37), so however much debris is
 * out, it is one draw call; it was a mesh, and a draw call, per piece.
 */
export class CrateChunks {
  private readonly chunks: Chunk[];
  private readonly mesh: Mesh;
  private readonly matrices = new Float32Array(CRATE_CHUNKS.pool * 16);
  private readonly colors = new Float32Array(CRATE_CHUNKS.pool * 4);
  private next = 0;
  private readonly random = Math.random;
  private readonly position = new Vector3();
  private readonly matrix = new Matrix();

  constructor(scene: Scene) {
    const material = new StandardMaterial('crate-chunk-mat', scene);
    material.diffuseColor = Color3.White(); // each piece's own color multiplies it
    material.specularColor = Color3.Black();
    material.alpha = 0.999; // below 1 so Babylon blends; each piece's color alpha does the fading
    const mesh = MeshBuilder.CreateBox('crate-chunks', { size: 1 }, scene);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.hasVertexAlpha = true;
    // Pieces are scattered and parked below the floor: the mesh's own bounds mean nothing.
    mesh.alwaysSelectAsActiveMesh = true;
    // Effects group: drawn after tanks, so a piece flying over a tank never counts as cover for its silhouette.
    mesh.renderingGroupId = RENDER_GROUP.effects;
    this.mesh = mesh;
    this.chunks = Array.from({ length: CRATE_CHUNKS.pool }, (): Chunk => ({
      active: false,
      state: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bounces: 0, resting: true },
      size: Vector3.One(),
      color: [1, 1, 1],
      rotation: Quaternion.Identity(),
      spinAxis: new Vector3(1, 0, 0),
      spin: 0,
      age: 0,
      lie: 0,
      settle: undefined,
    }));
    this.chunks.forEach((chunk, i) => this.park(chunk, i));
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    mesh.thinInstanceSetBuffer('color', this.colors, 4, false);
    mesh.setEnabled(false);
  }

  /** A crate of `width` × `depth` × `height` centered at Babylon (`x`, `z`) breaks. */
  burst(x: number, z: number, width: number, depth: number, height: number): void {
    for (const piece of CRATE_CHUNKS.pieces) {
      for (let i = 0; i < piece.count; i++) {
        this.throwPiece({ x, z, width, depth, height }, piece);
      }
    }
    this.mesh.setEnabled(true);
  }

  update(frameSeconds: number): void {
    if (!this.mesh.isEnabled()) {
      return;
    }
    let out = 0;
    let changed = false;
    this.chunks.forEach((chunk, i) => {
      if (chunk.active) {
        changed = this.updateChunk(chunk, i, frameSeconds) || changed;
        out++;
      }
    });
    if (changed) {
      this.upload();
    }
    this.mesh.setEnabled(out > 0);
  }

  clear(): void {
    this.chunks.forEach((chunk, i) => this.park(chunk, i));
    this.upload();
    this.mesh.setEnabled(false);
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }

  private upload(): void {
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('color');
  }

  private park(chunk: Chunk, index: number): void {
    chunk.active = false;
    PARKED.copyToArray(this.matrices, index * 16);
    this.colors.set([1, 1, 1, 0], index * 4);
  }

  private throwPiece(
    crate: { x: number; z: number; width: number; depth: number; height: number },
    piece: ChunkDef,
  ): void {
    const chunk = this.chunks[this.next];
    if (chunk === undefined) {
      return;
    }
    this.next = (this.next + 1) % this.chunks.length;
    // Its own x is the board's length, y its thickness, z its width.
    chunk.size.set(
      this.between(piece.length),
      this.between(piece.thickness),
      this.between(piece.width),
    );
    const { colors } = CRATE_CHUNKS;
    chunk.color = colors[Math.floor(this.random() * colors.length)] ?? colors[0];
    const angle = this.random() * Math.PI * 2;
    const out = this.between(piece.out);
    chunk.state = {
      x: crate.x + (this.random() - 0.5) * crate.width * 0.8,
      y: crate.height * (0.2 + 0.7 * this.random()),
      z: crate.z + (this.random() - 0.5) * crate.depth * 0.8,
      vx: Math.sin(angle) * out,
      vy: this.between(piece.up),
      vz: Math.cos(angle) * out,
      bounces: 0,
      resting: false,
    };
    chunk.rotation = Quaternion.RotationYawPitchRoll(
      this.random() * Math.PI * 2,
      (this.random() - 0.5) * Math.PI,
      (this.random() - 0.5) * Math.PI,
    );
    chunk.spinAxis.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
    chunk.spin = CRATE_CHUNKS.spin * (0.5 + this.random());
    chunk.age = 0;
    chunk.lie = CRATE_CHUNKS.lie;
    chunk.settle = undefined;
    chunk.active = true;
  }

  /** Whether anything about it changed this frame. */
  private updateChunk(chunk: Chunk, index: number, frameSeconds: number): boolean {
    const lyingStill = chunk.settle?.t === 1;
    if (lyingStill && chunk.lie === Number.POSITIVE_INFINITY) {
      return false; // there for good (P11): nothing to redraw
    }
    chunk.age += frameSeconds;
    const opacity = casingOpacity(chunk.age, chunk.lie, CRATE_CHUNKS.fade);
    if (opacity === 0) {
      this.park(chunk, index);
      return true;
    }
    const [r, g, b] = chunk.color;
    this.colors.set([r, g, b, opacity], index * 4);
    if (lyingStill) {
      return true; // lying still: only its fade changes
    }
    this.move(chunk, frameSeconds);
    this.position.set(chunk.state.x, chunk.state.y, chunk.state.z);
    Matrix.ComposeToRef(chunk.size, chunk.rotation, this.position, this.matrix);
    this.matrix.copyToArray(this.matrices, index * 16);
    return true;
  }

  /** Flies, tumbles and bounces; once down for good, eases into lying flat. */
  private move(chunk: Chunk, frameSeconds: number): void {
    const before = chunk.state;
    const restHeight = chunk.size.y / 2;
    chunk.state = stepCasing(before, frameSeconds, { ...CRATE_CHUNKS.physics, restHeight });
    if (chunk.state.bounces > before.bounces) {
      chunk.spin *= 0.4;
    }
    if (chunk.state.resting && !before.resting) {
      chunk.settle = { from: chunk.rotation.clone(), to: lyingFlat(chunk.rotation), t: 0 };
    }
    if (chunk.settle === undefined) {
      const turn = Quaternion.RotationAxis(chunk.spinAxis, chunk.spin * frameSeconds);
      chunk.rotation = turn.multiply(chunk.rotation);
      return;
    }
    const { settle } = chunk;
    settle.t = Math.min(1, settle.t + frameSeconds / CRATE_CHUNKS.settle);
    chunk.rotation = Quaternion.Slerp(settle.from, settle.to, settleEase(settle.t));
  }

  private between([low, high]: Range): number {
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
