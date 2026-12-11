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
import { Vec2 } from '../../sim/core/Vec2';
import { RENDER_GROUP } from '../renderGroups';
import type { ScatterSpot } from './Scatter';

/**
 * How a smoke screen looks (walker spike; Brendan: one billowing cloud that
 * covers, mid grey, popped in an air burst over the tank, fading away rather
 * than vanishing). Sizes in u, times in s.
 */
export const SMOKE_SCREEN = {
  /** The air burst: how high over the tank it pops. */
  burstHeight: 3.2,
  /** Puffs per u² of the screen's disc (~30 for 5.5 u). */
  density: 0.32,
  /** × the radius: puffs settle within this. */
  fill: 0.85,
  /** Each puff's size once grown (u), at a 5.5 u screen; scaled with the radius. */
  size: [3.4, 4.4],
  /** Size as it leaves the burst, × its full size. */
  burstSize: 0.3,
  /** Seconds to roll down and out to its place; outer puffs leave up to `stagger` s later. */
  settle: 1.4,
  stagger: 0.3,
  /** Extra growth over the screen's life, × its size. */
  swell: 0.12,
  /** The two layers' heights (u): darker below, lighter above. */
  heights: [0.45, 1.2],
  shades: [
    [0.72, 0.84],
    [0.88, 1],
  ],
  /** Wobble (u) and how fast (rad/s); a small fixed tilt and a very slow turn (the texture is lit from above). */
  wobble: 0.2,
  wobbleRate: 0.6,
  tilt: 0.25,
  spin: 0.05,
  opacity: 0.9,
  fadeIn: 0.25,
  /** As it thins: alpha falls as strength^this (stacked puffs hide a slow fade), and it swells, rises and spreads. */
  fadePower: 2.2,
  dissipate: { swell: 0.35, rise: 0.8, spread: 0.15 },
  /** Mid grey, lit (`diffuse`) plus a little of its own (`emissive`) so the shadowed side isn't black. */
  diffuse: [0.5, 0.51, 0.53],
  emissive: [0.17, 0.17, 0.18],
  /** Wisps curling off its edge and top (a particle scatter), per second at full strength. */
  wispsPerSecond: 14,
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
  readonly height: number;
  readonly size: number;
  readonly roll: number;
  readonly spin: number;
  readonly phase: number;
  readonly shade: number;
  /** 0 centre … 1 edge. */
  readonly out: number;
}

interface Screen {
  age: number;
  readonly puffs: readonly Puff[];
}

/**
 * Smoke screens (walker spike): each is a fixed set of big shaded puffs that
 * live as long as it does, so it reads as one cloud rather than particles
 * popping in and out. It pops overhead, and the puffs roll down and out over
 * the tank, swelling, inner ones first; then they drift and churn slowly,
 * with wisps curling off the edge (`wispSpots`), and as the sim thins the
 * screen they swell, rise, spread and fade, outer ones first. One
 * thin-instanced quad mesh, each puff facing the camera, drawn with the
 * effects without writing depth so the puffs blend. Cosmetic randomness (T-150).
 */
export class SmokeScreens {
  private readonly mesh: Mesh;
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array;
  private readonly capacity: number;
  private readonly screens = new Map<EntityId, Screen>();
  private readonly facing = new Matrix();
  private readonly roll = new Matrix();
  private readonly out = new Matrix();
  private readonly rotation = new Quaternion();
  private readonly scale = new Vector3();
  private readonly at = new Vector3();

  constructor(
    private readonly scene: Scene,
    texture: Texture,
  ) {
    this.capacity = SMOKE_SCREEN.maxScreens * maxPuffs();
    this.mesh = MeshBuilder.CreatePlane('smoke-screens', { size: 1 }, scene);
    const material = new StandardMaterial('smoke-screen-mat', scene);
    material.diffuseTexture = texture;
    material.useAlphaFromDiffuseTexture = true;
    material.diffuseColor = new Color3(...SMOKE_SCREEN.diffuse);
    material.emissiveColor = new Color3(...SMOKE_SCREEN.emissive);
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

  /** Whether `id` is new this frame (its air burst should pop). */
  isNew(id: EntityId): boolean {
    return !this.screens.has(id);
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

  /** Where wisps curl off each settled screen this frame: its rim and top, fewer as it thins. */
  wispSpots(drawn: readonly DrawnSmoke[], frameSeconds: number): ScatterSpot[] {
    const spots: ScatterSpot[] = [];
    for (const smoke of drawn) {
      const age = this.screens.get(smoke.id)?.age ?? 0;
      if (age < SMOKE_SCREEN.settle) {
        continue;
      }
      const wanted = SMOKE_SCREEN.wispsPerSecond * smoke.strength * frameSeconds;
      const count = Math.floor(wanted + Math.random());
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const reach = smoke.radius * (0.55 + Math.random() * 0.35);
        spots.push({
          position: smoke.position.add(Vec2.fromHeading(angle).scale(reach)),
          height: 1 + Math.random() * 1,
          radius: 0.4,
          chance: 1,
        });
      }
    }
    return spots;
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
    const { settle, stagger, burstSize, burstHeight, fadeIn, dissipate } = SMOKE_SCREEN;
    const centre = smoke.position;
    const t = screen.age;
    const fade = Math.min(1, t / fadeIn);
    const gone = 1 - smoke.strength;
    let i = start;
    for (const puff of screen.puffs) {
      // Inner puffs leave the burst first; each falls and spreads with its own easing.
      const s = clamp01((t - puff.out * stagger) / settle);
      const outward = easeOut(s);
      const down = easeInOut(s);
      const spread = 1 + dissipate.spread * gone;
      const wobble = SMOKE_SCREEN.wobble * Math.sin(t * SMOKE_SCREEN.wobbleRate + puff.phase);
      const x = centre.x + (puff.target.x * outward * spread + wobble);
      const z = centre.z + (puff.target.z * outward * spread + wobble * 0.7);
      const y = burstHeight + (puff.height - burstHeight) * down + dissipate.rise * gone;
      const grow = burstSize + (1 - burstSize) * outward;
      const swell = 1 + SMOKE_SCREEN.swell * Math.min(1, t / 9) + dissipate.swell * gone;
      // Thins with the sim, from the outside in; the power makes stacked puffs fade visibly.
      const thin = clamp01(smoke.strength * 1.3 - puff.out * 0.35) ** SMOKE_SCREEN.fadePower;
      const alpha = SMOKE_SCREEN.opacity * fade * thin;
      const roll = puff.roll + puff.spin * t;
      this.place(i++, x, y, z, puff.size * grow * swell, roll, puff.shade, alpha);
    }
    return i;
  }

  /** The camera's turn, so each quad faces it. */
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
    this.out.decompose(undefined, this.rotation);
    this.scale.set(size, size, size);
    this.at.set(x, y, z);
    Matrix.ComposeToRef(this.scale, this.rotation, this.at, this.out);
    this.out.copyToArray(this.matrices, index * 16);
    this.colours.set([shade, shade, shade, alpha], index * 4);
  }
}

function maxPuffs(): number {
  return Math.ceil(Math.PI * 7 * 7 * SMOKE_SCREEN.density);
}

/** Puffs spread over the disc (a sunflower spiral), two layers, the lower darker. */
function newScreen(radius: number): Screen {
  const { density, fill, size, heights, shades, tilt, spin } = SMOKE_SCREEN;
  const turn = Math.random() * Math.PI * 2;
  const total = Math.min(maxPuffs(), Math.round(Math.PI * radius * radius * density));
  const golden = Math.PI * (3 - Math.sqrt(5));
  const scale = radius / 5.5;
  const puffs: Puff[] = [];
  for (let i = 0; i < total; i++) {
    const out = fill * Math.sqrt((i + 0.5) / total);
    const angle = turn + i * golden + (Math.random() - 0.5) * 0.4;
    const layer = i % 2;
    const [dark, light] = shades[layer] ?? [0.8, 1];
    puffs.push({
      target: { x: Math.sin(angle) * radius * out, z: Math.cos(angle) * radius * out },
      height: (heights[layer] ?? 0.5) + Math.random() * 0.15,
      size: (size[0] + Math.random() * (size[1] - size[0])) * scale,
      roll: (Math.random() - 0.5) * 2 * tilt,
      spin: (Math.random() - 0.5) * 2 * spin,
      phase: Math.random() * Math.PI * 2,
      shade: dark + Math.random() * (light - dark),
      out: out / fill,
    });
  }
  return { age: 0, puffs };
}

function easeOut(s: number): number {
  return 1 - (1 - s) ** 3;
}

function easeInOut(s: number): number {
  return s < 0.5 ? 2 * s * s : 1 - (-2 * s + 2) ** 2 / 2;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
