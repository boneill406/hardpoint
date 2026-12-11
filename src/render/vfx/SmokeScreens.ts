import {
  Color3,
  Matrix,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Mesh, Scene, Texture } from '@babylonjs/core';
import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import { RENDER_GROUP } from '../renderGroups';

/**
 * How a smoke screen looks (walker spike; Brendan: one billowing cloud that
 * covers, coming out of the tank as a ring burst). Sizes in u, times in s.
 */
export const SMOKE_SCREEN = {
  /** Canisters thrown out all round, and how long they fly. */
  canisters: 8,
  flight: 0.3,
  /** × the radius: where the canisters burst, a ring round the tank. */
  ring: 0.75,
  /** Where canisters leave (u up) and how high they arc. */
  launchHeight: 1,
  arc: 0.7,
  canisterSize: 0.28,
  /** Puffs per u² of the screen's disc (~30 for 5.5 u). */
  density: 0.32,
  /** × the radius: puffs settle within this. */
  fill: 0.85,
  /** Each puff's size once grown (u), at a 5.5 u screen; scaled with the radius. */
  size: [3.4, 4.4],
  /** Size when it bursts out of its canister, × its full size. */
  burstSize: 0.3,
  /** Seconds to roll in from the ring to its place, and to grow. */
  settle: 1.3,
  /** Extra growth over the screen's life, × its size. */
  swell: 0.15,
  /** The two layers' heights (u). */
  heights: [0.45, 1.15],
  rise: 0.05,
  /** Wobble (u) and how fast (rad/s), and slow spin (rad/s). */
  wobble: 0.18,
  wobbleRate: 0.6,
  spin: 0.18,
  opacity: 0.92,
  fadeIn: 0.2,
  /** Brightness range of puffs (× the colour), so it has depth. */
  shade: [0.78, 1],
  colour: [0.74, 0.76, 0.78],
  canisterShade: 0.3,
  maxScreens: 6,
} as const;

/** A smoke screen this frame (walker spike). */
export interface DrawnSmoke {
  readonly id: EntityId;
  readonly position: Vec2;
  /** u: its full radius. */
  readonly radius: number;
  /** 1 thick … 0 gone (the sim's thinning). */
  readonly strength: number;
}

interface Puff {
  readonly target: { readonly x: number; readonly z: number };
  readonly canister: number;
  readonly height: number;
  readonly size: number;
  readonly roll: number;
  readonly spin: number;
  readonly phase: number;
  readonly shade: number;
}

interface Screen {
  age: number;
  readonly canisters: readonly { readonly x: number; readonly z: number }[];
  readonly puffs: readonly Puff[];
}

/**
 * Smoke screens (walker spike): each is a fixed set of big soft puffs that
 * live as long as it does, so it reads as one billowing cloud rather than
 * particles popping in and out. Canisters fly out from the tank in a ring,
 * burst, and their smoke rolls inward and swells until the cloud closes over
 * the tank; it then drifts, turns slowly and thins with the sim (outer puffs
 * first). One thin-instanced quad mesh, each puff facing the camera; drawn
 * with the effects, without writing depth, so puffs blend into each other.
 * Cosmetic randomness (T-150).
 */
export class SmokeScreens {
  private readonly mesh: Mesh;
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array;
  private readonly capacity: number;
  private readonly screens = new Map<EntityId, Screen>();
  private readonly facing = new Matrix();
  private readonly scratch = {
    scale: new Vector3(),
    rotation: new Quaternion(),
    at: new Vector3(),
  };
  private readonly roll = new Matrix();
  private readonly out = new Matrix();

  constructor(
    private readonly scene: Scene,
    texture: Texture,
  ) {
    const perScreen = SMOKE_SCREEN.canisters + maxPuffs();
    this.capacity = SMOKE_SCREEN.maxScreens * perScreen;
    this.mesh = MeshBuilder.CreatePlane('smoke-screens', { size: 1 }, scene);
    const material = new StandardMaterial('smoke-screen-mat', scene);
    material.diffuseTexture = texture;
    material.useAlphaFromDiffuseTexture = true;
    material.diffuseColor = new Color3(...SMOKE_SCREEN.colour);
    material.emissiveColor = new Color3(...SMOKE_SCREEN.colour).scale(0.55);
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    // Puffs blend into each other: no hard quad edges from depth.
    material.disableDepthWrite = true;
    material.alpha = 0.999;
    this.mesh.material = material;
    this.mesh.hasVertexAlpha = true;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.renderingGroupId = RENDER_GROUP.effects;
    // Before other see-through things in the group (the player's outline in smoke goes on top).
    this.mesh.alphaIndex = 0;
    this.matrices = new Float32Array(this.capacity * 16);
    this.colours = new Float32Array(this.capacity * 4);
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer('color', this.colours, 4, false);
    this.mesh.thinInstanceCount = 0;
  }

  update(drawn: readonly DrawnSmoke[], frameSeconds: number): void {
    const shown = drawn.slice(0, SMOKE_SCREEN.maxScreens);
    for (const id of [...this.screens.keys()]) {
      if (!shown.some((screen) => screen.id === id)) {
        this.screens.delete(id);
      }
    }
    this.cameraFacing();
    let count = 0;
    for (const smoke of shown) {
      let screen = this.screens.get(smoke.id);
      if (screen === undefined) {
        screen = newScreen(smoke.radius);
        this.screens.set(smoke.id, screen);
      }
      screen.age += frameSeconds;
      count = this.drawScreen(smoke, screen, count);
    }
    this.mesh.thinInstanceCount = count;
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('color');
  }

  clear(): void {
    this.screens.clear();
    this.mesh.thinInstanceCount = 0;
  }

  dispose(): void {
    this.mesh.material?.dispose();
    this.mesh.dispose();
  }

  private drawScreen(smoke: DrawnSmoke, screen: Screen, start: number): number {
    const { flight, launchHeight, arc, canisterSize, canisterShade } = SMOKE_SCREEN;
    const centre = smoke.position;
    let i = start;
    const t = screen.age;
    if (t < flight) {
      const s = t / flight;
      for (const burst of screen.canisters) {
        const x = centre.x + burst.x * s;
        const z = centre.z + burst.z * s;
        const y = launchHeight * (1 - s) + 0.3 * s + arc * Math.sin(Math.PI * s);
        this.place(i++, x, y, z, canisterSize, 0, canisterShade, 1);
      }
    }
    const thick = t - flight;
    if (thick <= 0) {
      return i;
    }
    const settle = easeOut(Math.min(1, thick / SMOKE_SCREEN.settle));
    const fadeIn = Math.min(1, thick / SMOKE_SCREEN.fadeIn);
    const reach = smoke.radius;
    for (const puff of screen.puffs) {
      const burst = screen.canisters[puff.canister] ?? { x: 0, z: 0 };
      const wobble = SMOKE_SCREEN.wobble * Math.sin(t * SMOKE_SCREEN.wobbleRate + puff.phase);
      const lx = burst.x + (puff.target.x - burst.x) * settle + wobble;
      const lz = burst.z + (puff.target.z - burst.z) * settle + wobble * 0.7;
      const grow = SMOKE_SCREEN.burstSize + (1 - SMOKE_SCREEN.burstSize) * settle;
      const size = puff.size * grow * (1 + SMOKE_SCREEN.swell * Math.min(1, t / 9));
      // Thins with the sim, from the outside in.
      const out = Math.hypot(puff.target.x, puff.target.z) / reach;
      const thin = clamp01(smoke.strength * 1.3 - out * 0.35);
      const alpha = SMOKE_SCREEN.opacity * fadeIn * thin;
      const y = puff.height + SMOKE_SCREEN.rise * t;
      const roll = puff.roll + puff.spin * t;
      this.place(i++, centre.x + lx, y, centre.z + lz, size, roll, puff.shade, alpha);
    }
    return i;
  }

  /** The camera's turn, so each quad faces it (puffs are round: only their roll differs). */
  private cameraFacing(): void {
    const camera = this.scene.activeCamera;
    if (camera === null) {
      Matrix.IdentityToRef(this.facing);
      return;
    }
    camera.getWorldMatrix().getRotationMatrixToRef(this.facing);
  }

  private place(
    index: number,
    x: number,
    y: number,
    z: number,
    size: number,
    roll: number,
    shade: number,
    alpha: number,
  ): void {
    if (index >= this.capacity) {
      return;
    }
    Matrix.RotationZToRef(roll, this.roll);
    this.roll.multiplyToRef(this.facing, this.out);
    this.out.decompose(undefined, this.scratch.rotation);
    this.scratch.scale.set(size, size, size);
    this.scratch.at.set(x, y, z);
    Matrix.ComposeToRef(this.scratch.scale, this.scratch.rotation, this.scratch.at, this.out);
    this.out.copyToArray(this.matrices, index * 16);
    this.colours.set([shade, shade, shade, alpha], index * 4);
  }
}

function maxPuffs(): number {
  return Math.ceil(Math.PI * 7 * 7 * SMOKE_SCREEN.density);
}

/** Canisters evenly round (a little off even), puffs spread over the disc (sunflower), each from its nearest canister. */
function newScreen(radius: number): Screen {
  const { canisters: count, ring, density, fill, size, heights, shade, spin } = SMOKE_SCREEN;
  const turn = Math.random() * Math.PI * 2;
  const angles = Array.from(
    { length: count },
    (_, k) => turn + (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3,
  );
  const canisters = angles.map((angle) => ({
    x: Math.sin(angle) * radius * ring,
    z: Math.cos(angle) * radius * ring,
  }));
  const total = Math.min(maxPuffs(), Math.round(Math.PI * radius * radius * density));
  const golden = Math.PI * (3 - Math.sqrt(5));
  const scale = radius / 5.5;
  const puffs: Puff[] = [];
  for (let i = 0; i < total; i++) {
    const r = radius * fill * Math.sqrt((i + 0.5) / total);
    const angle = turn + i * golden + (Math.random() - 0.5) * 0.4;
    const target = { x: Math.sin(angle) * r, z: Math.cos(angle) * r };
    puffs.push({
      target,
      canister: nearestCanister(angles, angle),
      height: (heights[i % 2] ?? 0.5) + Math.random() * 0.15,
      size: (size[0] + Math.random() * (size[1] - size[0])) * scale,
      roll: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 2 * spin,
      phase: Math.random() * Math.PI * 2,
      shade: shade[0] + Math.random() * (shade[1] - shade[0]),
    });
  }
  return { age: 0, canisters, puffs };
}

function nearestCanister(angles: readonly number[], angle: number): number {
  let best = 0;
  let bestGap = Number.POSITIVE_INFINITY;
  angles.forEach((candidate, k) => {
    const gap = Math.abs(Math.atan2(Math.sin(angle - candidate), Math.cos(angle - candidate)));
    if (gap < bestGap) {
      best = k;
      bestGap = gap;
    }
  });
  return best;
}

function easeOut(s: number): number {
  return 1 - (1 - s) ** 3;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
