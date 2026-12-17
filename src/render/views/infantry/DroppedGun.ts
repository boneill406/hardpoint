import {
  type Mesh,
  type Scene,
  type StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { clamp } from '../../../sim/core/scalar';
import { Vec2 } from '../../../sim/core/Vec2';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { toBabylonPosition } from '../../coords';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import type { Death, DeathCause } from './deaths';
import { buildGun } from './soldierBody';

/** How far (u) from his feet his gun lands, along the push and to one side. */
const LANDS: Readonly<Record<DeathCause, readonly [along: number, aside: number]>> = {
  shot: [0.1, 0.42],
  shell: [0.5, 0.55],
  blast: [0.8, 0.75],
  'run-over': [0.1, 0.55],
  burned: [0, 0.35],
};
/** Seconds in the air, and how high (u) it goes on the way. */
const DROP = { seconds: 0.45, high: 0.12 };
/** Lying on its side, the gun's middle is this high (u). */
const ON_ITS_SIDE = 0.05;
const HALF_ITS_LENGTH = 0.25;

/** A dead soldier's gun: flies from his hands and lands on its side. */
export class DroppedGun {
  private readonly root: TransformNode;
  private readonly mesh: Mesh;
  private readonly from: Vector3;
  private readonly to: Vector3;
  private readonly spin: number;

  constructor(
    scene: Scene,
    kit: SoldierKit,
    material: StandardMaterial,
    feet: Vector3,
    private readonly facing: number,
    death: Death,
  ) {
    this.root = new TransformNode('dropped-gun', scene);
    this.mesh = buildGun(scene, kit);
    this.mesh.parent = this.root;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.renderingGroupId = RENDER_GROUP.tanks;
    castShadow(this.mesh);
    // Turned about its own middle, not his feet.
    const middle = this.mesh.getBoundingInfo().boundingBox.center;
    this.mesh.position = middle.negate();
    const side = death.seed % 2 === 0 ? 1 : -1;
    const [far, aside] = LANDS[death.cause];
    // Not through the wall that stopped him.
    const along = Math.min(far, Math.max(0, (death.room ?? Infinity) - HALF_ITS_LENGTH));
    const way = Vec2.fromHeading(death.push).scale(along);
    const across = Vec2.fromHeading(death.push + (side * Math.PI) / 2).scale(aside);
    const held = Vec2.fromHeading(facing).scale(middle.z);
    this.from = feet.add(toBabylonPosition(held, middle.y));
    this.to = feet.add(toBabylonPosition(way.add(across), ON_ITS_SIDE));
    this.to.y = ON_ITS_SIDE;
    this.spin = side * (0.6 + (death.seed % 5) * 0.35);
    this.update(0);
  }

  update(age: number): void {
    const t = clamp(age / DROP.seconds, 0, 1);
    this.root.position = Vector3.Lerp(this.from, this.to, t);
    const fallen = t * t;
    this.root.position.y =
      this.from.y + (this.to.y - this.from.y) * fallen + DROP.high * 4 * t * (1 - t);
    this.root.rotation.set(0, this.facing + this.spin * t, (Math.PI / 2) * t);
  }

  dispose(): void {
    this.root.dispose(false, false);
  }
}
