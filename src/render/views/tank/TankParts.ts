import { isToyLook } from '../../toy/toyLook';
import { Color3, Mesh, MeshBuilder, StandardMaterial, VertexData } from '@babylonjs/core';
import type { Scene, TransformNode } from '@babylonjs/core';
import { convexLoft, type Point3 } from './convexLoft';

/** Where a part sits on its parent node, and how it is turned. */
interface Placement {
  readonly parent: TransformNode;
  readonly at?: Point3;
  /** Rotation about x (rad): positive tips the front down. */
  readonly pitch?: number;
}

/**
 * Makes a tank model's pieces and keeps its materials (M7-2b2): what every
 * body builder shares. One material per role, so the model can merge each
 * moving part's pieces into one mesh per material.
 */
export class TankParts {
  readonly materials = new Map<string, StandardMaterial>();
  /** What glows by itself, kept under the hit flash (which used to put the lamps out for good). */
  readonly glows = new Map<StandardMaterial, Color3>();

  constructor(
    readonly scene: Scene,
    readonly name: string,
  ) {}

  /** One shared material per part role; matte, like the rest of the slice's placeholder look. */
  material(role: string, color: Color3): StandardMaterial {
    const existing = this.materials.get(role);
    if (existing !== undefined) {
      return existing;
    }
    const material = new StandardMaterial(`${this.name}-${role}-mat`, this.scene);
    material.diffuseColor = color;
    material.specularColor = new Color3(0.08, 0.08, 0.08);
    if (isToyLook()) {
      // Plastic: a soft, wide shine (the toy looks).
      material.specularColor = new Color3(0.22, 0.22, 0.22);
      material.specularPower = 32;
    }
    this.materials.set(role, material);
    return material;
  }

  /** A material that gives off `glow` whatever the light (lamps, the heavy's engine). */
  glowing(role: string, color: Color3, glow: Color3): StandardMaterial {
    const material = this.material(role, color);
    material.emissiveColor = glow.clone();
    this.glows.set(material, glow);
    return material;
  }

  box(part: string, size: Point3, material: StandardMaterial, place: Placement): Mesh {
    const [width, height, depth] = size;
    const mesh = MeshBuilder.CreateBox(
      `${this.name}-${part}`,
      { width, height, depth },
      this.scene,
    );
    return this.place(mesh, material, place);
  }

  /** An upright cylinder; `top` is its upper diameter when it tapers. */
  disc(
    part: string,
    size: {
      readonly diameter: number;
      readonly height: number;
      readonly sides: number;
      readonly top?: number;
    },
    material: StandardMaterial,
    place: Placement,
  ): Mesh {
    const mesh = MeshBuilder.CreateCylinder(
      `${this.name}-${part}`,
      {
        diameterBottom: size.diameter,
        diameterTop: size.top ?? size.diameter,
        height: size.height,
        tessellation: size.sides,
      },
      this.scene,
    );
    return this.place(mesh, material, place);
  }

  /**
   * A side profile (points as [forward, up], convex) drawn out to `width`
   * across the tank: sloped hulls.
   */
  profile(
    part: string,
    outline: readonly (readonly [number, number])[],
    width: number,
    material: StandardMaterial,
    place: Placement,
  ): Mesh {
    const side = (x: number): Point3[] => outline.map(([z, y]) => [x, y, z]);
    return this.loft(part, side(-width / 2), side(width / 2), material, place);
  }

  /**
   * A top-view outline (points as [right, forward], convex) raised from 0 to
   * `height`, shrunk to `taper` of its size at the top: angled turrets.
   */
  raised(
    part: string,
    outline: readonly (readonly [number, number])[],
    height: number,
    taper: number,
    material: StandardMaterial,
    place: Placement,
  ): Mesh {
    const bottom = outline.map(([x, z]): Point3 => [x, 0, z]);
    const top = outline.map(([x, z]): Point3 => [x * taper, height, z * taper]);
    return this.loft(part, bottom, top, material, place);
  }

  /** A solid between two outlines with the same number of points (`convexLoft`). */
  loft(
    part: string,
    from: readonly Point3[],
    to: readonly Point3[],
    material: StandardMaterial,
    place: Placement,
  ): Mesh {
    const { positions, normals, indices } = convexLoft(from, to);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = indices;
    // Unused, but pieces only merge when they all have the same attributes.
    data.uvs = new Array<number>((positions.length / 3) * 2).fill(0);
    const mesh = new Mesh(`${this.name}-${part}`, this.scene);
    data.applyToMesh(mesh);
    return this.place(mesh, material, place);
  }

  private place(mesh: Mesh, material: StandardMaterial, { parent, at, pitch }: Placement): Mesh {
    mesh.material = material;
    mesh.parent = parent;
    if (at !== undefined) {
      mesh.position.set(...at);
    }
    mesh.rotation.x = pitch ?? 0;
    return mesh;
  }
}
