import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Arena } from '../../sim/arena/Arena';
import type { SightFan } from './SightFan';

/**
 * The haze's look: blue-gray and drifting, with wide soft edges, so it can't
 * be taken for a shadow (those are dark, crisp and all fall one way; Brendan).
 * `alpha`: how thick. `texelsPerUnit`: coarse on purpose, since stretching it
 * softens it. `maxTexels`: the longest side, for the campaign's big floors.
 * `edges`: light spilling past the edge of sight, each as far (u) and as
 * strong, so the haze thins toward what you see. `banks`: the size (u) of the
 * pattern of thicker and thinner haze; `drift`: how fast it moves (u/s).
 */
const HAZE = {
  alpha: 0.72,
  texelsPerUnit: 4,
  maxTexels: 640,
  edges: [
    { reach: 0.75, strength: 0.3 },
    { reach: 0.45, strength: 0.4 },
    { reach: 0.15, strength: 1 },
  ],
  height: 0.05,
  thin: [74, 86, 102],
  thick: [124, 138, 156],
  banks: 16,
  drift: { x: 0.5, z: 0.22 },
} as const;
/** The pattern's picture: its side in pixels and how many soft banks it holds. */
const BANKS = { size: 128, count: 26 };

/**
 * The ground you can't see, under a drifting haze (fog of war): one
 * see-through sheet just over the floor and its marks, with each eye's seen
 * ground cut out of it. It lies on the floor only: walls and cover stand
 * through it, so the arena still reads.
 */
export class FogView {
  private readonly mesh: Mesh;
  private readonly material: StandardMaterial;
  private readonly texture: DynamicTexture;
  /** The haze's color: thicker and thinner banks, repeated across the floor. */
  private readonly banks: DynamicTexture;
  private readonly scale: number;

  constructor(
    scene: Scene,
    private readonly arena: Arena,
  ) {
    const { width, depth } = arena.def;
    this.scale = Math.min(HAZE.texelsPerUnit, HAZE.maxTexels / Math.max(width, depth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * this.scale);
    canvas.height = Math.ceil(depth * this.scale);
    // Kept in memory, not on the graphics card: copying it back from there each redraw is slow.
    canvas.getContext('2d', { willReadFrequently: true });
    this.texture = new DynamicTexture('fog-of-war', canvas, scene, false);
    this.texture.hasAlpha = true;
    this.texture.wrapU = DynamicTexture.CLAMP_ADDRESSMODE;
    this.texture.wrapV = DynamicTexture.CLAMP_ADDRESSMODE;
    this.material = new StandardMaterial('fog-of-war-mat', scene);
    this.material.diffuseColor = Color3.Black();
    this.material.specularColor = Color3.Black();
    this.material.disableLighting = true;
    this.banks = bankTexture(scene);
    this.banks.uScale = width / HAZE.banks;
    this.banks.vScale = depth / HAZE.banks;
    this.material.emissiveTexture = this.banks;
    this.material.opacityTexture = this.texture;
    this.material.disableDepthWrite = true;
    this.mesh = MeshBuilder.CreateGround('fog-of-war', { width, height: depth }, scene);
    this.mesh.position.y = HAZE.height;
    this.mesh.material = this.material;
    this.mesh.isPickable = false;
    // After the scorches and tread marks it darkens.
    this.mesh.alphaIndex = 1000;
    this.mesh.freezeWorldMatrix();
    this.draw([]); // all haze, and drawn while the game loads, so its shader is ready
  }

  /** Lights what these eyes see; undefined lifts the fog. */
  show(fans: readonly SightFan[] | undefined): void {
    this.mesh.setEnabled(fans !== undefined);
    if (fans !== undefined) {
      this.draw(fans);
    }
  }

  /** Once per frame: the banks drift. */
  update(seconds: number): void {
    this.banks.uOffset = (this.banks.uOffset + (HAZE.drift.x * seconds) / HAZE.banks) % 1;
    this.banks.vOffset = (this.banks.vOffset + (HAZE.drift.z * seconds) / HAZE.banks) % 1;
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.banks.dispose();
  }

  private draw(fans: readonly SightFan[]): void {
    const { width, height } = this.texture.getSize();
    const context = this.texture.getContext() as CanvasRenderingContext2D;
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, width, height);
    context.fillStyle = `rgba(0, 0, 0, ${HAZE.alpha})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = '#000';
    context.strokeStyle = '#000';
    context.lineJoin = 'round';
    for (const fan of fans) {
      context.beginPath();
      // The picture's top is the arena's far (+z) side.
      fan.outline((x, z) =>
        context.lineTo(
          (x + this.arena.halfWidth) * this.scale,
          (this.arena.halfDepth - z) * this.scale,
        ),
      );
      context.closePath();
      context.fill();
      for (const { reach, strength } of HAZE.edges) {
        context.globalAlpha = strength;
        context.lineWidth = 2 * reach * this.scale;
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    this.texture.update();
  }
}

/** Soft banks of thicker haze on thinner, wrapping round at the picture's edges so it repeats without a seam. */
function bankTexture(scene: Scene): DynamicTexture {
  const { size, count } = BANKS;
  const texture = new DynamicTexture('fog-banks', size, scene, true);
  const context = texture.getContext() as CanvasRenderingContext2D;
  context.fillStyle = `rgb(${HAZE.thin.join(', ')})`;
  context.fillRect(0, 0, size, size);
  const thick = HAZE.thick.join(', ');
  for (let i = 0; i < count; i++) {
    // Cosmetic randomness, so `Math.random` (render layer, not the sim).
    const radius = size * (0.1 + Math.random() * 0.16);
    const x = Math.random() * size;
    const y = Math.random() * size;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const [cx, cy] = [x + dx, y + dy];
        const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
        glow.addColorStop(0, `rgba(${thick}, 0.5)`);
        glow.addColorStop(1, `rgba(${thick}, 0)`);
        context.fillStyle = glow;
        context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }
    }
  }
  texture.update();
  return texture;
}
