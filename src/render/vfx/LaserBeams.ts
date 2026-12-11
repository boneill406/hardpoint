import {
  Color3,
  Constants,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
} from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { LASER_BEAM } from './effects';

interface Beam {
  readonly node: TransformNode;
  readonly core: Mesh;
  readonly glow: Mesh;
  /** Real seconds since its gun last fired. */
  age: number;
}

/**
 * Laser beams (walker spike): one per firing gun, kept and reused, shown
 * while the gun fires each tick and hidden a moment after it stops. A hot
 * core in a red glow, both self-lit and additive (bloom picks them up), drawn
 * from the muzzle the sim reports to where the beam touched, fading along its
 * length as it weakens (per-vertex alpha from `intensityAt`).
 */
export class LaserBeams {
  private readonly beams = new Map<string, Beam>();
  private readonly coreMaterial: StandardMaterial;
  private readonly glowMaterial: StandardMaterial;

  constructor(
    private readonly scene: Scene,
    private readonly height: number,
  ) {
    this.coreMaterial = this.material('laser-core', LASER_BEAM.core.colour, 0.999);
    this.glowMaterial = this.material(
      'laser-glow',
      LASER_BEAM.glow.colour,
      LASER_BEAM.glow.opacity,
    );
  }

  /** Gun `key` fired this tick from `from` along `heading`, reaching `length` u; `intensityAt(d)` 0 … 1. */
  fire(
    key: string,
    from: Vec2,
    heading: number,
    length: number,
    intensityAt: (distance: number) => number,
  ): void {
    const beam = this.beams.get(key) ?? this.create(key);
    beam.age = 0;
    beam.node.setEnabled(true);
    beam.node.position = toBabylonPosition(from, this.height);
    beam.node.rotation.y = toBabylonRotationY(heading);
    for (const [mesh, width] of [
      [beam.core, LASER_BEAM.core.width],
      [beam.glow, LASER_BEAM.glow.width],
    ] as const) {
      const span = Math.max(length, 0.01);
      mesh.scaling.set(width, width, span);
      fadeAlong(mesh, (z) => intensityAt(z * span));
    }
  }

  update(frameSeconds: number): void {
    for (const beam of this.beams.values()) {
      beam.age += frameSeconds;
      if (beam.age > LASER_BEAM.holdSeconds) {
        beam.node.setEnabled(false);
      }
    }
  }

  clear(): void {
    for (const beam of this.beams.values()) {
      beam.node.setEnabled(false);
    }
  }

  dispose(): void {
    for (const beam of this.beams.values()) {
      beam.node.dispose(false, false);
    }
    this.beams.clear();
    this.coreMaterial.dispose();
    this.glowMaterial.dispose();
  }

  private create(key: string): Beam {
    const node = new TransformNode(`laser-${key}`, this.scene);
    const core = this.cylinder(`laser-core-${key}`, node, this.coreMaterial);
    const glow = this.cylinder(`laser-glow-${key}`, node, this.glowMaterial);
    const beam = { node, core, glow, age: 0 };
    this.beams.set(key, beam);
    return beam;
  }

  /** A unit-length tube from its node along +z (z 0 … 1), in rings so its fade has stops. */
  private cylinder(name: string, parent: TransformNode, material: StandardMaterial): Mesh {
    const mesh = MeshBuilder.CreateCylinder(
      name,
      {
        height: 1,
        diameter: 1,
        tessellation: 8,
        subdivisions: LASER_BEAM.segments,
        updatable: true,
      },
      this.scene,
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = 0.5;
    mesh.bakeCurrentTransformIntoVertices();
    mesh.material = material;
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.parent = parent;
    mesh.renderingGroupId = RENDER_GROUP.effects;
    return mesh;
  }

  private material(name: string, colour: readonly number[], alpha: number): StandardMaterial {
    const material = new StandardMaterial(name, this.scene);
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.emissiveColor = new Color3(colour[0] ?? 1, colour[1] ?? 0, colour[2] ?? 0);
    material.disableLighting = true;
    material.alpha = alpha;
    material.alphaMode = Constants.ALPHA_ADD;
    return material;
  }
}

/** Per-vertex alpha along the tube: `strength(z)` for each vertex at z (0 … 1). */
function fadeAlong(mesh: Mesh, strength: (z: number) => number): void {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const colours: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const z = Math.min(1, Math.max(0, positions[i + 2] ?? 0));
    colours.push(1, 1, 1, strength(z));
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colours, true);
}
