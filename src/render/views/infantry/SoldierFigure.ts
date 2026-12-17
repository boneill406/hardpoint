import {
  Bone,
  BoundingInfo,
  Color3,
  Matrix,
  type Mesh,
  Skeleton,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { toBabylonPosition, toBabylonRotationY } from '../../coords';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { bodyJoints, type BodyJoints } from './bodyJoints';
import { buildSoldier, CHEST, HIP, type Joint, JOINTS, KNEE, NECK, SHIN } from './soldierBody';
import { fallAt, type SoldierPose } from './soldierMotion';

/** His knees give as he goes down (rad of bend per rad of tipping). */
const BUCKLE = 0.5;
/** Lying dead on his pack, his middle is this far (u) off the floor. */
const LYING_HEIGHT = 0.21;

/** Each joint's parent, and where it sits against it (u) when he stands straight. */
const RIG: Readonly<
  Record<Joint, { readonly on?: Joint; readonly at: readonly [number, number, number] }>
> = {
  body: { at: [0, 0, 0] },
  pelvis: { on: 'body', at: [0, HIP.height, 0] },
  chest: { on: 'pelvis', at: [0, 0, 0] },
  arms: { on: 'chest', at: [0, CHEST - HIP.height, 0] },
  head: { on: 'chest', at: [0, NECK - HIP.height, 0] },
  'thigh-left': { on: 'pelvis', at: [-HIP.apart, 0, 0] },
  'shin-left': { on: 'thigh-left', at: [0, -KNEE, 0] },
  'foot-left': { on: 'shin-left', at: [0, -SHIN, 0] },
  'thigh-right': { on: 'pelvis', at: [HIP.apart, 0, 0] },
  'shin-right': { on: 'thigh-right', at: [0, -KNEE, 0] },
  'foot-right': { on: 'shin-right', at: [0, -SHIN, 0] },
};

/**
 * One soldier (infantry plan): body, gear and gun in a single mesh colored by
 * vertex, moved by a skeleton of eleven joints. One draw call each.
 */
export class SoldierFigure {
  readonly root: TransformNode;
  private readonly mesh: Mesh;
  private readonly skeleton: Skeleton;
  private readonly bones: ReadonlyMap<Joint, Bone>;
  private joints: BodyJoints | undefined;

  constructor(
    private readonly scene: Scene,
    name: string,
    faction: Faction,
    private readonly kit: SoldierKit,
    material: StandardMaterial,
    parent: TransformNode,
  ) {
    this.root = new TransformNode(name, scene);
    this.root.parent = parent;
    this.mesh = buildSoldier(scene, faction, kit);
    this.mesh.name = `${name}-part`;
    this.mesh.parent = this.root;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.renderingGroupId = RENDER_GROUP.tanks;
    this.mesh.numBoneInfluencers = 1;
    // Upright, lying or in the air: never culled while any of him shows.
    this.mesh.setBoundingInfo(new BoundingInfo(new Vector3(-1, 0, -1), new Vector3(1, 1.5, 1)));
    castShadow(this.mesh);
    this.skeleton = new Skeleton(`${name}-skeleton`, name, scene);
    this.skeleton.useTextureToStoreBoneMatrices = false;
    this.bones = addBones(this.skeleton);
    this.mesh.skeleton = this.skeleton;
  }

  /** How far (u) his gun is below where he'd hold it standing: shots are drawn from there. */
  get gunDrop(): number {
    return this.joints?.gunDrop ?? 0;
  }

  pose(pose: SoldierPose): void {
    this.root.position = toBabylonPosition(pose.position);
    this.root.rotation.y = toBabylonRotationY(pose.heading);
    this.joints = bodyJoints(pose, this.kit);
    this.apply(this.joints);
  }

  /**
   * Hit: goes down where they stand, lies there a moment and fades. The figure
   * looks after itself from here, since its squad may already be gone.
   */
  fall(): void {
    this.root.parent = null;
    const look = new StandardMaterial(`${this.root.name}-fallen`, this.scene);
    look.specularColor = Color3.Black();
    this.mesh.material = look;
    const from = this.joints;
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
      if (from !== undefined) {
        this.apply(fallen(from, now.tip));
      }
      look.alpha = now.opacity;
    });
  }

  dispose(): void {
    this.skeleton.dispose();
    this.root.dispose(false, false);
  }

  private apply({ body, height, back, pelvis, chest, arms, head, legs }: BodyJoints): void {
    this.turn('body', body, 0, 0);
    // The hips ride where his legs put them, whatever else he does.
    this.place('body', new Vector3(0, height, back));
    this.turn('pelvis', pelvis.pitch, pelvis.yaw, pelvis.roll);
    this.turn('chest', chest.pitch, chest.yaw, chest.roll);
    this.turn('arms', arms.pitch, arms.yaw, 0);
    this.turn('head', head.pitch, head.yaw, 0);
    (['left', 'right'] as const).forEach((side, i) => {
      const leg = legs[i === 0 ? 0 : 1];
      this.turn(`thigh-${side}`, leg.hip, 0, 0);
      this.turn(`shin-${side}`, leg.knee, 0, 0);
      this.turn(`foot-${side}`, leg.ankle, 0, 0);
    });
  }

  private turn(joint: Joint, pitch: number, yaw: number, roll: number): void {
    const bone = this.bones.get(joint);
    if (bone !== undefined) {
      bone.rotation = new Vector3(pitch, yaw, roll);
    }
  }

  private place(joint: Joint, at: Vector3): void {
    const bone = this.bones.get(joint);
    if (bone !== undefined) {
      bone.position = at;
    }
  }
}

/** Tipping over backward from however he stood, his knees giving. Someone already lying down stays as he is. */
function fallen(from: BodyJoints, tip: number): BodyJoints {
  if (from.body > 1) {
    return from;
  }
  const through = tip / (Math.PI / 2);
  const give = (leg: BodyJoints['legs'][0]): BodyJoints['legs'][0] => ({
    hip: leg.hip * (1 - through * 0.7),
    knee: Math.max(leg.knee * (1 - through * 0.7), tip * BUCKLE),
    ankle: leg.ankle * (1 - through),
  });
  return {
    ...from,
    body: from.body - tip,
    height: from.height * (1 - through) + LYING_HEIGHT * through,
    back: from.back,
    legs: [give(from.legs[0]), give(from.legs[1])],
  };
}

function addBones(skeleton: Skeleton): ReadonlyMap<Joint, Bone> {
  const bones = new Map<Joint, Bone>();
  for (const joint of JOINTS) {
    const { on, at } = RIG[joint];
    const parent = on === undefined ? null : (bones.get(on) ?? null);
    bones.set(joint, new Bone(joint, skeleton, parent, Matrix.Translation(...at)));
  }
  return bones;
}
