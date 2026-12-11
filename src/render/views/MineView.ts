import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Transform } from '../../sim/core/Transform';
import type { Hazard } from '../../sim/hazards/Hazard';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import type { EntityView, FrameTiming } from './EntityView';
import { MINE_LOOK, mineBlinkRate } from './mineBlink';

/**
 * A mine on the floor (walker spike, deployables): a squat dark disc with a
 * red lamp on top. The lamp stays dark until the mine arms, then blinks,
 * faster the closer the nearest tank that could set it off gets (weapons
 * design §10: readability). Read-only: it only looks at the mine and the
 * tanks' positions.
 */
export class MineView implements EntityView {
  private readonly root: TransformNode;
  private readonly lampMaterial: StandardMaterial;
  private readonly meshes: Mesh[] = [];
  /** Where the blink cycle is, 0 … 1. */
  private phase = 0;

  constructor(
    scene: Scene,
    name: string,
    private readonly hazard: Hazard,
    /** The tanks in the world this frame. */
    private readonly vehicles: () => readonly Vehicle[],
  ) {
    this.root = new TransformNode(name, scene);
    const body = MeshBuilder.CreateCylinder(
      `${name}-body`,
      { diameter: MINE_LOOK.diameter, height: MINE_LOOK.height, tessellation: 16 },
      scene,
    );
    const bodyMaterial = new StandardMaterial(`${name}-body-mat`, scene);
    bodyMaterial.diffuseColor = Color3.FromHexString(MINE_LOOK.body);
    bodyMaterial.specularColor = new Color3(0.15, 0.15, 0.15);
    body.material = bodyMaterial;
    body.position.y = MINE_LOOK.height / 2;
    const lamp = MeshBuilder.CreateSphere(
      `${name}-lamp`,
      { diameter: MINE_LOOK.lamp, segments: 8 },
      scene,
    );
    this.lampMaterial = new StandardMaterial(`${name}-lamp-mat`, scene);
    this.lampMaterial.disableLighting = true;
    this.lampMaterial.emissiveColor = Color3.FromHexString(MINE_LOOK.lampOff);
    lamp.material = this.lampMaterial;
    lamp.position.y = MINE_LOOK.height;
    for (const mesh of [body, lamp]) {
      mesh.parent = this.root;
      mesh.isPickable = false;
      mesh.renderingGroupId = RENDER_GROUP.arena;
      this.meshes.push(mesh);
    }
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.root.position = toBabylonPosition(transform.position);
    const mine = this.hazard.mine;
    if (mine?.isDisabled === true) {
      // Render-only randomness (T-150): a shorted-out flicker.
      const lit = Math.random() < MINE_LOOK.shortedFlicker;
      this.lampMaterial.emissiveColor = Color3.FromHexString(
        lit ? MINE_LOOK.lampShorted : MINE_LOOK.lampOff,
      );
      return;
    }
    if (mine === undefined || !mine.armed) {
      this.lampMaterial.emissiveColor = Color3.FromHexString(MINE_LOOK.lampOff);
      return;
    }
    const rate = mineBlinkRate(this.nearestThreat(), mine.def.triggerRadius);
    this.phase = (this.phase + rate * frame.seconds) % 1;
    const lit = this.phase < MINE_LOOK.duty;
    this.lampMaterial.emissiveColor = Color3.FromHexString(
      lit ? MINE_LOOK.lampOn : MINE_LOOK.lampOff,
    );
  }

  /** Distance (u) to the nearest tank that could set it off; infinite if none. */
  private nearestThreat(): number {
    const mine = this.hazard.mine;
    const at = this.hazard.transform.position;
    let nearest = Number.POSITIVE_INFINITY;
    for (const vehicle of this.vehicles()) {
      if (vehicle.faction !== mine?.faction) {
        nearest = Math.min(nearest, vehicle.transform.position.distanceTo(at));
      }
    }
    return nearest;
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.material?.dispose();
    }
    this.root.dispose(false, false);
  }
}
