import { Color3, type Mesh, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { toBabylonPosition, toBabylonRotationY } from '../../coords';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { buildShin, buildThigh, buildTrunk, HIP, KNEE } from './soldierBody';
import { fallAt, legAngles, type SoldierPose } from './soldierMotion';

/** Lying down, the figure's middle is this far (u) off the floor. */
const LYING_HEIGHT = 0.09;
/** Leans into a run (rad). */
const LEAN = 0.2;
/** Keeps the toes out of the floor as a foot rolls (u): below it, they'd show as if seen through cover. */
const LIFT = 0.022;

/** His knees give as he goes down (rad of bend per rad of tipping). */
const BUCKLE = 0.5;

interface Leg {
  readonly thigh: Mesh;
  readonly shin: Mesh;
}

/**
 * One soldier (infantry plan): body, gear and gun in a single mesh colored by
 * vertex, and two legs that bend at the hip and knee. Five draw calls each.
 */
export class SoldierFigure {
  readonly root: TransformNode;
  /** Tips forward to lie down, back when hit. */
  private readonly body: TransformNode;
  /** The legs turn to the way he walks while his chest and gun stay on the target. */
  private readonly hips: TransformNode;
  private readonly trunk: Mesh;
  private readonly legs: readonly [Leg, Leg];
  private readonly meshes: readonly Mesh[];

  constructor(
    private readonly scene: Scene,
    name: string,
    faction: Faction,
    kit: SoldierKit,
    material: StandardMaterial,
    parent: TransformNode,
  ) {
    this.root = new TransformNode(name, scene);
    this.root.parent = parent;
    this.body = new TransformNode(`${name}-body`, scene);
    this.body.parent = this.root;
    this.hips = new TransformNode(`${name}-hips`, scene);
    this.hips.parent = this.body;
    this.trunk = buildTrunk(scene, faction, kit);
    this.trunk.parent = this.body;
    this.legs = [this.addLeg(faction, -1), this.addLeg(faction, 1)];
    this.meshes = [this.trunk, ...this.legs.flatMap(({ thigh, shin }) => [thigh, shin])];
    for (const mesh of this.meshes) {
      mesh.name = `${name}-part`;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.renderingGroupId = RENDER_GROUP.tanks;
      castShadow(mesh);
    }
  }

  pose(pose: SoldierPose): void {
    this.root.position = toBabylonPosition(pose.position);
    this.root.rotation.y = toBabylonRotationY(pose.heading);
    const upright = 1 - pose.prone;
    this.body.rotation.x = (pose.prone * Math.PI) / 2;
    this.leanForward(LEAN * pose.effort * upright);
    this.body.position.y = pose.prone * LYING_HEIGHT + LIFT * upright + pose.lift;
    // Lying down, the feet go back so the middle stays where it stood.
    this.body.position.z = -pose.prone * HIP.height;
    this.hips.rotation.y = pose.hips * upright;
    this.legs.forEach(({ thigh, shin }, i) => {
      const angles = legAngles(pose, i === 0 ? -1 : 1);
      thigh.rotation.x = angles.hip;
      shin.rotation.x = angles.knee;
    });
  }

  /**
   * Hit: goes down where they stand, lies there a moment and fades. The figure
   * looks after itself from here, since its squad may already be gone.
   */
  fall(): void {
    this.root.parent = null;
    const look = new StandardMaterial(`${this.root.name}-fallen`, this.scene);
    look.specularColor = Color3.Black();
    for (const mesh of this.meshes) {
      mesh.material = look;
    }
    const from = this.body.rotation.x;
    let age = 0;
    const observer = this.scene.onBeforeRenderObservable.add(() => {
      age += this.scene.getEngine().getDeltaTime() / 1000;
      const now = fallAt(age);
      if (now === undefined) {
        this.scene.onBeforeRenderObservable.remove(observer);
        this.dispose();
        look.dispose();
        return;
      }
      // Someone already lying down stays as they are.
      this.body.rotation.x = from > 1 ? from : from - now.tip;
      this.body.position.y = LYING_HEIGHT * Math.min(1, now.tip);
      for (const { shin } of this.legs) {
        shin.rotation.x = Math.max(shin.rotation.x, now.tip * BUCKLE);
      }
      look.alpha = now.opacity;
    });
  }

  dispose(): void {
    this.root.dispose(false, false);
  }

  /** From the hips, whatever the trunk's own origin (the floor) would do. */
  private leanForward(lean: number): void {
    this.trunk.rotation.x = lean;
    this.trunk.position.y = HIP.height * (1 - Math.cos(lean));
    this.trunk.position.z = -HIP.height * Math.sin(lean);
  }

  private addLeg(faction: Faction, side: -1 | 1): Leg {
    const thigh = buildThigh(this.scene, faction);
    thigh.parent = this.hips;
    thigh.position.set(side * HIP.apart, HIP.height, 0);
    const shin = buildShin(this.scene, faction);
    shin.parent = thigh;
    shin.position.set(0, -KNEE, 0);
    return { thigh, shin };
  }
}
