import {
  Color3,
  Matrix,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { CASINGS, type CasingKind, type CasingKindDef } from './effects';
import {
  casingOpacity,
  lyingYaw,
  settleEase,
  stepCasing,
  type CasingPhysics,
  type CasingState,
} from './casingMotion';

interface Casing {
  active: boolean;
  state: CasingState;
  rotation: Quaternion;
  /** Tumble rate (rad/s) about a random axis; slows at each bounce. */
  spin: number;
  readonly spinAxis: Vector3;
  /** Set once it lands for good: the orientation it eases from and to, and how far along. */
  settle: { readonly from: Quaternion; readonly to: Quaternion; t: number } | undefined;
  age: number;
  /** Drawn size × the kind's (the gun's `visualScale`). */
  scale: Vector3;
  /** Lying flat and solid: nothing about it changes until it is reused (P11). */
  still: boolean;
}

interface Pool {
  readonly def: CasingKindDef;
  readonly physics: CasingPhysics;
  readonly casings: Casing[];
  /** One mesh for the whole pool: each casing is a GPU thin instance (matrix + color). */
  readonly mesh: Mesh;
  readonly matrices: Float32Array;
  readonly colors: Float32Array;
  next: number;
  /** Something moved this frame: the buffers go up to the GPU again. */
  changed: boolean;
}

/** Where an unused casing is parked (below the floor, fully transparent). */
const PARKED = Matrix.Translation(0, -100, 0);

/**
 * Spent shell casings (M6-2b, plan D11): the MG pours small brass out to its
 * left (the coax's side), the cannon pops a big case out of the back of the
 * turret a moment after firing, the autocannon throws one aside per round. Each casing flies and tumbles, bounces on the
 * floor (`stepCasing`; MG twice, cannon three times) with its spin slowing
 * each time, then eases into lying flat pointing the way it was already
 * pointing (no snap) and lies there for good (P11), until a new one needs
 * its place in the pool. Render-only: casings don't collide.
 *
 * Drawn as GPU thin instances, one mesh per kind (M7 performance): a long MG
 * burst left ~50 casings out, each a draw call of its own; now a whole kind is
 * one draw call. Each casing is reused oldest-first.
 */
export class Casings {
  private readonly pools: Record<CasingKind, Pool>;
  /** Render-side randomness (spread and tumble of each ejection): fine here, not the sim. */
  private readonly random = Math.random;
  private readonly position = new Vector3();
  private readonly matrix = new Matrix();

  constructor(scene: Scene) {
    this.pools = {
      mg: this.createPool(scene, 'mg', CASINGS.mg),
      cannon: this.createPool(scene, 'cannon', CASINGS.cannon),
      autocannon: this.createPool(scene, 'autocannon', CASINGS.autocannon),
    };
  }

  /**
   * Throws a casing out of a gun whose breech is at `breech` (`height` u up),
   * facing `heading`: sideways and up for the MG, back and up for the cannon
   * (directions from `CASINGS`). `scale` sizes it (a bigger gun's bigger case).
   */
  eject(kind: CasingKind, breech: Vec2, height: number, heading: number, scale = 1): void {
    const pool = this.pools[kind];
    const casing = pool.casings[pool.next];
    if (casing === undefined) {
      return;
    }
    pool.next = (pool.next + 1) % pool.casings.length;
    const { def } = pool;
    const forward = Vec2.fromHeading(heading);
    const right = Vec2.fromHeading(heading + Math.PI / 2);
    const velocity = right
      .scale(this.between(def.side))
      .add(forward.scale(-this.between(def.back)));
    const start = toBabylonPosition(breech, height);
    casing.state = {
      x: start.x,
      y: start.y,
      z: start.z,
      vx: velocity.x,
      vy: this.between(def.up),
      vz: velocity.z,
      bounces: 0,
      resting: false,
    };
    casing.spin = def.spin * (0.6 + 0.4 * this.random());
    casing.spinAxis
      .set(this.random() - 0.5, (this.random() - 0.5) * 0.4, this.random() - 0.5)
      .normalize();
    casing.settle = undefined;
    casing.age = 0;
    casing.scale.setAll(scale);
    casing.still = false;
    pool.changed = true;
    // Leaves the breech lying across the gun, as a spent case does.
    casing.rotation = Quaternion.RotationYawPitchRoll(heading, Math.PI / 2, 0);
    casing.active = true;
  }

  update(frameSeconds: number): void {
    for (const pool of Object.values(this.pools)) {
      pool.casings.forEach((casing, i) => {
        if (casing.active && !casing.still) {
          this.updateCasing(pool, casing, i, frameSeconds);
          pool.changed = true;
        }
      });
      if (pool.changed) {
        pool.mesh.thinInstanceBufferUpdated('matrix');
        pool.mesh.thinInstanceBufferUpdated('color');
        pool.changed = false;
      }
    }
  }

  clear(): void {
    for (const pool of Object.values(this.pools)) {
      pool.casings.forEach((casing, i) => this.park(pool, casing, i));
      pool.mesh.thinInstanceBufferUpdated('matrix');
      pool.mesh.thinInstanceBufferUpdated('color');
    }
  }

  dispose(): void {
    for (const pool of Object.values(this.pools)) {
      pool.mesh.dispose(false, true);
    }
  }

  private updateCasing(pool: Pool, casing: Casing, index: number, frameSeconds: number): void {
    casing.age += frameSeconds;
    const before = casing.state;
    casing.state = stepCasing(before, frameSeconds, pool.physics);
    const { state } = casing;
    if (state.bounces > before.bounces) {
      casing.spin *= CASINGS.spinKept;
    }
    if (state.resting && !before.resting) {
      casing.settle = { from: casing.rotation.clone(), to: this.lyingFlat(casing.rotation), t: 0 };
    }
    if (casing.settle !== undefined) {
      casing.settle.t = Math.min(1, casing.settle.t + frameSeconds / CASINGS.settle);
      casing.rotation = Quaternion.Slerp(
        casing.settle.from,
        casing.settle.to,
        settleEase(casing.settle.t),
      );
    } else {
      const turn = Quaternion.RotationAxis(casing.spinAxis, casing.spin * frameSeconds);
      casing.rotation = turn.multiply(casing.rotation);
    }
    const opacity = casingOpacity(casing.age, CASINGS.lie, CASINGS.fade);
    if (opacity === 0) {
      this.park(pool, casing, index);
      return;
    }
    this.position.set(state.x, state.y, state.z);
    Matrix.ComposeToRef(casing.scale, casing.rotation, this.position, this.matrix);
    this.matrix.copyToArray(pool.matrices, index * 16);
    pool.colors.set([1, 1, 1, opacity], index * 4);
    // Settled and never fading: drawn as it is from now on.
    casing.still = casing.settle?.t === 1 && CASINGS.lie === Number.POSITIVE_INFINITY;
  }

  private park(pool: Pool, casing: Casing, index: number): void {
    casing.active = false;
    PARKED.copyToArray(pool.matrices, index * 16);
    pool.colors.set([1, 1, 1, 0], index * 4);
  }

  /** Lying on its side along the floor, pointing the way its long axis points now. */
  private lyingFlat(rotation: Quaternion): Quaternion {
    const axis = Vector3.Up().rotateByQuaternionToRef(rotation, new Vector3());
    const yaw = lyingYaw(axis, this.random() * Math.PI * 2);
    return Quaternion.RotationYawPitchRoll(yaw, Math.PI / 2, 0);
  }

  private createPool(scene: Scene, kind: CasingKind, def: CasingKindDef): Pool {
    const material = new StandardMaterial(`casing-${kind}-mat`, scene);
    material.diffuseColor = new Color3(...def.color);
    material.specularColor = new Color3(0.6, 0.5, 0.3);
    material.specularPower = 24;
    // Below 1 so Babylon blends; each casing's color alpha does the fading.
    material.alpha = 0.999;
    const mesh = MeshBuilder.CreateCylinder(
      `casings-${kind}`,
      { height: def.length, diameter: def.diameter, tessellation: 8 },
      scene,
    );
    mesh.material = material;
    mesh.isPickable = false;
    mesh.hasVertexAlpha = true;
    // Casings are scattered and parked below the floor: the mesh's own bounds mean nothing.
    mesh.alwaysSelectAsActiveMesh = true;
    // Effects group: drawn after tanks, so a casing flying over a tank never counts as cover for its silhouette.
    mesh.renderingGroupId = RENDER_GROUP.effects;
    const matrices = new Float32Array(def.pool * 16);
    const colors = new Float32Array(def.pool * 4);
    const casings = Array.from({ length: def.pool }, (): Casing => ({
      active: false,
      state: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, bounces: 0, resting: true },
      rotation: Quaternion.Identity(),
      spin: 0,
      spinAxis: new Vector3(1, 0, 0),
      settle: undefined,
      age: Number.POSITIVE_INFINITY,
      scale: Vector3.One(),
      still: false,
    }));
    const physics = { ...CASINGS.physics, maxBounces: def.bounces, restHeight: def.diameter / 2 };
    const pool: Pool = { def, physics, casings, mesh, matrices, colors, next: 0, changed: false };
    casings.forEach((casing, i) => this.park(pool, casing, i));
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
    mesh.thinInstanceSetBuffer('color', colors, 4, false);
    return pool;
  }

  private between([low, high]: readonly [number, number]): number {
    return low + this.random() * (high - low);
  }
}
