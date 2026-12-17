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
  VertexBuffer,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { angleDelta } from '../../../sim/core/angles';
import { Vec2 } from '../../../sim/core/Vec2';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { toBabylonPosition, toBabylonRotationY } from '../../coords';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { bodyJoints, type BodyJoints } from './bodyJoints';
import { type Angles, chooseFall, type Death, flight, limpPose, opacityAt } from './deaths';
import { DroppedGun } from './DroppedGun';
import {
  buildSoldier,
  CHEST,
  HIP,
  type Joint,
  JOINTS,
  KNEE,
  NECK,
  SHIN,
  SHOULDER,
} from './soldierBody';
import type { SoldierPose } from './soldierMotion';

/** A body at rest lies this far (u) clear of the floor: below it he'd show as if seen through cover. */
const CLEAR = 0.006;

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
  'arm-left': { on: 'arms', at: [-SHOULDER.apart, SHOULDER.height - CHEST, 0] },
  'arm-right': { on: 'arms', at: [SHOULDER.apart, SHOULDER.height - CHEST, 0] },
  gun: { on: 'arms', at: [0, 0, 0] },
};

/**
 * One soldier (infantry plan): body, gear and gun in a single mesh colored by
 * vertex, moved by a skeleton of fourteen joints. One draw call each.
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
   * Hit: goes down the way `death` says, lies there a while and fades. The
   * figure looks after itself from here: its soldier is already gone.
   */
  fall(death: Death): void {
    this.root.parent = null;
    const look = new StandardMaterial(`${this.root.name}-fallen`, this.scene);
    look.specularColor = Color3.Black();
    this.mesh.material = look;
    const facing = this.root.rotation.y;
    const fall = chooseFall(death, facing, this.isDown);
    const turn = fall.facing === undefined ? 0 : angleDelta(facing, death.push + fall.facing);
    const mirrored = Math.floor(death.seed / 2) % 2 === 1;
    const from = this.angles();
    const start = this.root.position.clone();
    const way = toBabylonPosition(Vec2.fromHeading(death.push));
    const gun = new DroppedGun(this.scene, this.kit, look, start, facing, death);
    this.bones.get('gun')?.setScale(new Vector3(0, 0, 0));
    const settled = fall.frames.at(-1)?.at ?? 0;
    let age = 0;
    let resting = false;
    const observer = this.scene.onBeforeRenderObservable.add(() => {
      age += this.scene.getEngine().getDeltaTime() / 1000;
      const opacity = opacityAt(fall, age);
      if (opacity === undefined) {
        this.scene.onBeforeRenderObservable.remove(observer);
        gun.dispose();
        this.dispose();
        look.dispose();
        return;
      }
      look.alpha = opacity;
      gun.update(age);
      if (!resting) {
        this.lie(limpPose(fall, from, age, mirrored));
        const { along, up } = flight(fall, age);
        this.root.rotation.y = facing + turn * Math.min(1, age / (settled * 0.6));
        this.root.position = start.add(way.scale(along));
        // Whatever of him is lowest touches the floor, however his limbs lie.
        this.root.position.y = up + CLEAR - this.lowest();
        resting = age >= settled;
      }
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

  private get isDown(): boolean {
    return (this.joints?.body ?? 0) > 1;
  }

  private angles(): Record<Joint, Angles> {
    return Object.fromEntries(
      [...this.bones].map(([joint, { rotation }]): [string, Angles] => [
        joint,
        [rotation.x, rotation.y, rotation.z],
      ]),
    ) as Record<Joint, Angles>;
  }

  private lie(pose: Readonly<Record<Joint, Angles>>): void {
    this.place('body', Vector3.Zero());
    for (const joint of JOINTS) {
      this.turn(joint, ...pose[joint]);
    }
  }

  /** How high the lowest point of him is above his feet's level (u), as his joints are now. */
  private lowest(): number {
    this.skeleton.prepare(true);
    const points = this.mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
    const joints = this.mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [];
    const matrices = this.skeleton.getTransformMatrices(this.mesh);
    let low = Number.POSITIVE_INFINITY;
    for (let i = 0, v = 0; i < points.length; i += 3, v += 4) {
      const m = (joints[v] ?? 0) * 16;
      const y =
        (points[i] ?? 0) * (matrices[m + 1] ?? 0) +
        (points[i + 1] ?? 0) * (matrices[m + 5] ?? 0) +
        (points[i + 2] ?? 0) * (matrices[m + 9] ?? 0) +
        (matrices[m + 13] ?? 0);
      low = Math.min(low, y);
    }
    return low;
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

function addBones(skeleton: Skeleton): ReadonlyMap<Joint, Bone> {
  const bones = new Map<Joint, Bone>();
  for (const joint of JOINTS) {
    const { on, at } = RIG[joint];
    const parent = on === undefined ? null : (bones.get(on) ?? null);
    bones.set(joint, new Bone(joint, skeleton, parent, Matrix.Translation(...at)));
  }
  return bones;
}
