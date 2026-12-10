import { TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Transform } from '../../sim/core/Transform';
import { toBabylonPosition } from '../coords';
import type { EntityView } from './EntityView';

/**
 * A hazard's place in the scene (walker spike): an empty node. Up to 80 napalm
 * patches burn at once, so they aren't drawn one mesh each: `Renderer`
 * gathers them every frame into one batch of glows (`FireGlows`) and flame
 * particles (`Scatter`). The view exists because every entity has one.
 */
export class HazardView implements EntityView {
  private readonly node: TransformNode;

  constructor(scene: Scene, name: string) {
    this.node = new TransformNode(name, scene);
  }

  update(transform: Transform): void {
    this.node.position = toBabylonPosition(transform.position);
  }

  dispose(): void {
    this.node.dispose();
  }
}
