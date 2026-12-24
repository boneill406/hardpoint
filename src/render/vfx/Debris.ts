import {
  Color3,
  CreateBoxVertexData,
  CreatePolyhedronVertexData,
  Matrix,
  Mesh,
  Quaternion,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { RENDER_GROUP } from '../renderGroups';
import type { ChunkDef, DebrisDef } from './effects';
import { onFootprint } from './footprint';
import { casingOpacity, settleEase, stepCasing, type CasingState } from './casingMotion';

type Shape = NonNullable<ChunkDef['shape']>;

/** One shape's mesh and its thin instances: a slot per piece in the pool, parked unless that piece has this shape. */
interface Layer {
  readonly mesh: Mesh;
  readonly matrices: Float32Array;
  readonly colors: Float32Array;
}

/** How far each half of a bent plate is folded up (rad). */
const BEND = 0.4;

interface Chunk {
  active: boolean;
  shape: Shape;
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
 * Something breaking apart: a crate (M6-4, plan D14: planks, splinters and
 * chips) or a wreck shot apart (wrecks plan W4: plates, chunks and bits of
 * charred metal), by its `DebrisDef`. Pieces are thrown out and up from the
 * thing's footprint, tumble, bounce, then ease over `settle` s into lying flat
 * (like casings, so a long board never sinks into the floor), and lie there
 * (Brendan, 2026-12-13: cubes looked like tiny crates). Each piece is a unit
 * shape (a box, a bent plate or a lump: W4, Brendan: "lots of rectangles")
 * scaled to its size, in one of the def's tones. Same flight math as casings
 * (`stepCasing`). Render-only, not collidable.
 *
 * Drawn as GPU thin instances of one mesh per shape (P37), so however much
 * debris is out, it is a draw call or three; it was a mesh, and a draw call,
 * per piece.
 */
export class Debris {
  private readonly chunks: Chunk[];
  private readonly layers = new Map<Shape, Layer>();
  private enabled = false;
  private next = 0;
  private readonly random = Math.random;
  private readonly position = new Vector3();
  private readonly matrix = new Matrix();

  constructor(
    scene: Scene,
    private readonly def: DebrisDef,
    name: string,
  ) {
    const material = new StandardMaterial(`${name}-mat`, scene);
    material.diffuseColor = Color3.White(); // each piece's own color multiplies it
    material.specularColor = Color3.Black();
    material.alpha = 0.999; // below 1 so Babylon blends; each piece's color alpha does the fading
    const shapes = new Set(def.pieces.map((piece) => piece.shape ?? 'box'));
    for (const shape of shapes) {
      const mesh = new Mesh(`${name}-${shape}`, scene);
      unitShape(shape).applyToMesh(mesh);
      mesh.material = material;
      mesh.isPickable = false;
      mesh.hasVertexAlpha = true;
      // Pieces are scattered and parked below the floor: the mesh's own bounds mean nothing.
      mesh.alwaysSelectAsActiveMesh = true;
      // Effects group: drawn after tanks, so a piece flying over a tank never counts as cover for its silhouette.
      mesh.renderingGroupId = RENDER_GROUP.effects;
      const layer = {
        mesh,
        matrices: new Float32Array(def.pool * 16),
        colors: new Float32Array(def.pool * 4),
      };
      for (let i = 0; i < def.pool; i++) {
        parkSlot(layer, i);
      }
      mesh.thinInstanceSetBuffer('matrix', layer.matrices, 16, false);
      mesh.thinInstanceSetBuffer('color', layer.colors, 4, false);
      mesh.setEnabled(false);
      this.layers.set(shape, layer);
    }
    // Unused, a piece is parked on a mesh this debris has (W7: a wreck's bits have no boxes).
    const first = def.pieces[0]?.shape ?? 'box';
    this.chunks = Array.from({ length: def.pool }, (): Chunk => ({
      active: false,
      shape: first,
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
  }

  /**
   * A thing `width` wide, `depth` long (along `heading`) and `height` tall,
   * centered at Babylon (`x`, `z`), breaks.
   */
  burst(x: number, z: number, width: number, depth: number, height: number, heading = 0): void {
    for (const piece of this.def.pieces) {
      for (let i = 0; i < piece.count; i++) {
        this.throwPiece({ x, z, width, depth, height, heading }, piece);
      }
    }
    this.enable(true);
  }

  update(frameSeconds: number): void {
    if (!this.enabled) {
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
    this.enable(out > 0);
  }

  clear(): void {
    this.chunks.forEach((chunk, i) => this.park(chunk, i));
    this.upload();
    this.enable(false);
  }

  dispose(): void {
    const meshes = [...this.layers.values()].map((layer) => layer.mesh);
    meshes.forEach((mesh, i) => mesh.dispose(false, i === meshes.length - 1));
  }

  private enable(on: boolean): void {
    this.enabled = on;
    this.layers.forEach((layer) => layer.mesh.setEnabled(on));
  }

  private upload(): void {
    this.layers.forEach(({ mesh }) => {
      mesh.thinInstanceBufferUpdated('matrix');
      mesh.thinInstanceBufferUpdated('color');
    });
  }

  private layerOf(chunk: Chunk): Layer {
    const layer = this.layers.get(chunk.shape);
    if (layer === undefined) {
      throw new Error(`Debris has no ${chunk.shape} mesh`);
    }
    return layer;
  }

  private park(chunk: Chunk, index: number): void {
    chunk.active = false;
    parkSlot(this.layerOf(chunk), index);
  }

  private throwPiece(
    from: {
      x: number;
      z: number;
      width: number;
      depth: number;
      height: number;
      heading: number;
    },
    piece: ChunkDef,
  ): void {
    const index = this.next;
    const chunk = this.chunks[index];
    if (chunk === undefined) {
      return;
    }
    this.next = (index + 1) % this.chunks.length;
    // The piece it was (the oldest, its slot needed now) goes from its own mesh.
    this.park(chunk, index);
    chunk.shape = piece.shape ?? 'box';
    // Its own x is the board's length, y its thickness, z its width.
    chunk.size.set(
      this.between(piece.length),
      this.between(piece.thickness),
      this.between(piece.width),
    );
    const { colors } = this.def;
    chunk.color = colors[Math.floor(this.random() * colors.length)] ?? [1, 1, 1];
    const angle = this.random() * Math.PI * 2;
    const out = this.between(piece.out);
    const start = onFootprint(
      from,
      (this.random() - 0.5) * from.width * 0.8,
      (this.random() - 0.5) * from.depth * 0.8,
    );
    chunk.state = {
      x: start.x,
      y: from.height * (0.2 + 0.7 * this.random()),
      z: start.z,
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
    chunk.spin = this.def.spin * (0.5 + this.random());
    chunk.age = 0;
    chunk.lie = this.def.lie;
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
    const opacity = casingOpacity(chunk.age, chunk.lie, this.def.fade);
    if (opacity === 0) {
      this.park(chunk, index);
      return true;
    }
    const layer = this.layerOf(chunk);
    const [r, g, b] = chunk.color;
    layer.colors.set([r, g, b, opacity], index * 4);
    if (lyingStill) {
      return true; // lying still: only its fade changes
    }
    this.move(chunk, frameSeconds);
    this.position.set(chunk.state.x, chunk.state.y, chunk.state.z);
    Matrix.ComposeToRef(chunk.size, chunk.rotation, this.position, this.matrix);
    this.matrix.copyToArray(layer.matrices, index * 16);
    return true;
  }

  /** Flies, tumbles and bounces; once down for good, eases into lying flat. */
  private move(chunk: Chunk, frameSeconds: number): void {
    const before = chunk.state;
    const restHeight = chunk.size.y / 2;
    chunk.state = stepCasing(before, frameSeconds, { ...this.def.physics, restHeight });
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
    settle.t = Math.min(1, settle.t + frameSeconds / this.def.settle);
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

function parkSlot(layer: Layer, index: number): void {
  PARKED.copyToArray(layer.matrices, index * 16);
  layer.colors.set([1, 1, 1, 0], index * 4);
}

/**
 * A shape filling a unit box: its length along x, thickness along y, width
 * along z, so a piece scales it as it would a box. A bent plate's "thickness"
 * is its whole height, fold and all; its plate is about a quarter of that.
 */
function unitShape(shape: Shape): VertexData {
  switch (shape) {
    case 'box':
      return CreateBoxVertexData({ size: 1 });
    case 'bent': {
      // A plate folded across its length: each half tipped up BEND.
      const half = (): VertexData => CreateBoxVertexData({ width: 0.5, height: 0.067, depth: 1 });
      const left = half();
      left.transform(Matrix.Translation(-0.25, 0, 0).multiply(Matrix.RotationZ(-BEND)));
      const right = half();
      right.transform(Matrix.Translation(0.25, 0, 0).multiply(Matrix.RotationZ(BEND)));
      left.merge(right);
      return fitUnitBox(left);
    }
    case 'lump':
      // A dodecahedron, squashed by each piece's size into an irregular lump.
      return fitUnitBox(CreatePolyhedronVertexData({ type: 2, flat: true }));
  }
}

/** Moves and stretches a shape to fill the unit box about the origin, so it rests on the floor as a box would. */
function fitUnitBox(data: VertexData): VertexData {
  const positions = data.positions ?? [];
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    const axis = i % 3;
    low[axis] = Math.min(low[axis] ?? Infinity, value);
    high[axis] = Math.max(high[axis] ?? -Infinity, value);
  });
  const [x0 = 0, y0 = 0, z0 = 0] = low;
  const [x1 = 1, y1 = 1, z1 = 1] = high;
  const center = Matrix.Translation(-(x0 + x1) / 2, -(y0 + y1) / 2, -(z0 + z1) / 2);
  data.transform(center.multiply(Matrix.Scaling(1 / (x1 - x0), 1 / (y1 - y0), 1 / (z1 - z0))));
  return data;
}
