import { Constants, RawTexture, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { heatAlong, heatDim, heatGlow } from '../tankMotion';

/** Steps from cold to full heat in the ramp textures; the graphics card blends between them. */
const STEPS = 64;

/**
 * Heat that runs along a barrel (P61): hottest at the tip, while
 * the base stays cold. The glow colors sit in a small ramp texture, cold to
 * full heat, and each vertex's texture coordinate says what share of the
 * gun's heat it gets (`heatAlong`). Scaling the texture by the heat then moves
 * the whole barrel through the ramp, so nothing is redrawn each frame.
 */
export class BarrelHeat {
  private readonly glow: RawTexture;
  private readonly dim: RawTexture;

  constructor(scene: Scene) {
    this.glow = ramp(scene, heatGlow);
    this.dim = ramp(scene, (heat) => [heatDim(heat), heatDim(heat), heatDim(heat)]);
    this.set(0);
  }

  /**
   * Makes `materials` show the heat, on every mesh under `gun` that uses them.
   * Call before the gun moves or merges: places are measured along `gun`'s z.
   */
  paint(gun: TransformNode, materials: readonly StandardMaterial[]): void {
    const meshes = gun
      .getChildMeshes(false)
      .filter((mesh) => materials.some((material) => material === mesh.material));
    const places = meshes.map((mesh) => placesAlong(gun, mesh));
    const all = places.flat();
    const base = all.reduce((least, z) => Math.min(least, z), Infinity);
    const tip = all.reduce((most, z) => Math.max(most, z), -Infinity);
    meshes.forEach((mesh, i) => {
      const uvs = (places[i] ?? []).flatMap((z) => [0.5, heatAlong(z, base, tip)]);
      mesh.setVerticesData(VertexBuffer.UVKind, uvs);
    });
    for (const material of materials) {
      material.emissiveTexture = this.glow;
      material.diffuseTexture = this.dim;
      // Or the glow would be dimmed along with the steel, dullest where it is hottest.
      material.useEmissiveAsIllumination = true;
    }
  }

  /** 0 cold … 1 full, at the tip. */
  set(heat: number): void {
    this.glow.vScale = heat;
    this.dim.vScale = heat;
  }

  dispose(): void {
    this.glow.dispose();
    this.dim.dispose();
  }
}

/** Each vertex's distance (u) along `gun`'s axis, forward positive. */
function placesAlong(gun: TransformNode, mesh: AbstractMesh): number[] {
  const toGun = mesh
    .computeWorldMatrix(true)
    .multiply(gun.computeWorldMatrix(true).clone().invert());
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const places: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    places.push(Vector3.TransformCoordinates(Vector3.FromArray(positions, i), toGun).z);
  }
  return places;
}

/** A one-pixel-wide texture running from cold (v = 0) to full heat (v = 1), holding its ends beyond them. */
function ramp(
  scene: Scene,
  color: (heat: number) => readonly [number, number, number],
): RawTexture {
  const pixels = new Uint8Array(STEPS * 4);
  for (let i = 0; i < STEPS; i++) {
    const [r, g, b] = color(i / (STEPS - 1));
    pixels.set([r * 255, g * 255, b * 255, 255], i * 4);
  }
  const texture = RawTexture.CreateRGBATexture(
    pixels,
    1,
    STEPS,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
  );
  texture.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return texture;
}
