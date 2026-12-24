import { castShadow } from '../shadows';
import { Color3, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Prop, PropKind } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import type { EntityView } from './EntityView';
import { PROP_HEIGHT } from '../../sim/defs/arenas';

/** A crate's drawn height (u, the sim's `PROP_HEIGHT`): it hides a hull but not a turret. Also used for its break-apart (M6-4). */
export const CRATE_HEIGHT = PROP_HEIGHT.crate;

/** Cosmetic heights (u): pillars stand above a tank, crates hide a hull but not a turret. */
const LOOK: Readonly<Record<PropKind, { readonly height: number; readonly color: Color3 }>> = {
  pillar: { height: PROP_HEIGHT.pillar, color: new Color3(0.5, 0.5, 0.52) },
  crate: { height: CRATE_HEIGHT, color: new Color3(0.55, 0.4, 0.22) },
  // Dark red steel: shut. An open door is gone.
  door: { height: PROP_HEIGHT.door, color: new Color3(0.5, 0.2, 0.14) },
  // Drawn by `BarricadeView`; here only so every kind has a look.
  barricade: { height: PROP_HEIGHT.barricade, color: new Color3(0.29, 0.32, 0.3) },
  // Drawn by `WreckView` (wrecks plan W2); here only so every kind has a look.
  wreck: { height: PROP_HEIGHT.wreck, color: new Color3(0.13, 0.12, 0.11) },
  // Drawn by `ConcreteView` (concrete plan); here only so every kind has a look.
  concreteBarrier: { height: PROP_HEIGHT.concreteBarrier, color: new Color3(0.6, 0.59, 0.56) },
  concreteWall: { height: PROP_HEIGHT.concreteWall, color: new Color3(0.6, 0.59, 0.56) },
};

/**
 * A pillar or crate: a box exactly the size of the prop's footprint (its
 * collision box from M2-3). Disposed by `RenderBridge` when a crate is destroyed.
 */
export class PropView implements EntityView {
  private readonly mesh: Mesh;
  private readonly height: number;

  constructor(scene: Scene, name: string, prop: Prop) {
    const look = LOOK[prop.kind];
    this.height = look.height;
    this.mesh = MeshBuilder.CreateBox(
      name,
      { width: prop.size.width, depth: prop.size.depth, height: look.height },
      scene,
    );
    const material = new StandardMaterial(`${name}-mat`, scene);
    material.diffuseColor = look.color;
    material.specularColor = Color3.Black();
    this.mesh.material = material;
    castShadow(this.mesh);
  }

  update(transform: Transform): void {
    this.mesh.position = toBabylonPosition(transform.position, this.height / 2);
    this.mesh.rotation.y = toBabylonRotationY(transform.heading);
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }
}
