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
import { launch } from '../../ragdoll/launch';
import type { Ragdoll } from '../../ragdoll/Ragdoll';
import { ragdollParts } from '../../ragdoll/ragdollParts';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { bodyJoints, type BodyJoints } from './bodyJoints';
import { BodyFire } from './BodyFire';
import { clearOfCover } from './clearOfCover';
import { bodyOpacity, chooseFall, type Death, flight, limpPose, momentsOf } from './deaths';
import { DroppedGun } from './DroppedGun';
import { CLEAR, fallFrames } from './fallFrames';
import { buildModelGun, gunLiftOf } from './gunModels';
import { ARM_SIDES, heldArms } from './heldArms';
import { layOut, limpArms } from './layOut';
import { JERK, LooseBody, wobble } from './LooseBody';
import { type Angles, modelRig, type Outline, outlineOf, placeJoints, RIG, type Rig } from './rig';
import { buildGun, buildSoldier, type Joint, JOINTS } from './soldierBody';
import { buildModelSoldier, MODEL_INFLUENCES, type SoldierModels } from './soldierModel';
import type { SoldierPose } from './soldierMotion';

/** Once his fall is over he goes on settling for this long (s). */
const SETTLING = 0.9;
/** A corpse at rest this near the floor (u) is lowered or raised onto it: his mesh, not his shapes, touches it. */
const ON_THE_FLOOR = 0.03;

/** Where flames start on him: a joint, and the spot on its part (u from the joint). */
const FLAMES: readonly (readonly [Joint, number, number, number])[] = [
  ['chest', 0, 0.26, 0],
  ['chest', 0.06, 0.16, 0.05],
  ['chest', -0.06, 0.18, -0.06],
  ['head', 0, 0.08, 0],
  ['arm-left', 0, -0.08, 0.06],
  ['arm-right', 0, -0.08, 0.06],
  ['forearm-left', 0, 0, 0],
  ['forearm-right', 0, 0, 0],
  ['thigh-left', 0, -0.12, 0],
  ['thigh-right', 0, -0.12, 0],
  ['shin-left', 0, -0.06, 0],
  ['shin-right', 0, -0.06, 0],
];

/**
 * One soldier (infantry plan): body, gear and gun in a single mesh colored by
 * vertex, moved by a skeleton of eighteen joints. One draw call each. Given
 * the models (soldier models plan M2; every kit since M3b), his body is the
 * downloaded soldier's, textured, on the same joints, so every pose, fall and
 * death is unchanged; his arms bend at his own elbows and wrists to close his
 * hands on his gun's grips (M3c).
 */
export class SoldierFigure {
  readonly root: TransformNode;
  private readonly mesh: Mesh;
  private readonly skeleton: Skeleton;
  private readonly bones: ReadonlyMap<Joint, Bone>;
  /** Where his joints are: the model's arms bend at his own elbows and wrists. */
  private readonly rig: Rig;
  /** Whether his body is the model's, drawn with its texture sheet. */
  readonly textured: boolean;
  private joints: BodyJoints | undefined;
  private fire: BodyFire | undefined;
  /** Seconds since he fell, and his age when he was told to go (P11). */
  private downFor = 0;
  private leftAt: number | undefined;
  /** One frame of his fall, once he has fallen; false once he is gone. */
  private down: ((seconds: number) => boolean) | undefined;

  constructor(
    private readonly scene: Scene,
    name: string,
    private readonly faction: Faction,
    private readonly kit: SoldierKit,
    private readonly material: StandardMaterial,
    parent: TransformNode,
    private readonly models?: SoldierModels,
  ) {
    this.root = new TransformNode(name, scene);
    this.root.parent = parent;
    this.textured = models !== undefined;
    this.mesh =
      models === undefined
        ? buildSoldier(scene, faction, kit)
        : buildModelSoldier(scene, models, faction, kit);
    this.mesh.name = `${name}-part`;
    this.mesh.parent = this.root;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.renderingGroupId = RENDER_GROUP.tanks;
    // The model bends smoothly at his joints; the body built in code is rigid parts.
    this.mesh.numBoneInfluencers = this.textured ? MODEL_INFLUENCES : 1;
    // Upright, lying or in the air: never culled while any of him shows.
    this.mesh.setBoundingInfo(new BoundingInfo(new Vector3(-1, 0, -1), new Vector3(1, 1.5, 1)));
    castShadow(this.mesh);
    this.skeleton = new Skeleton(`${name}-skeleton`, name, scene);
    this.skeleton.useTextureToStoreBoneMatrices = false;
    this.rig = models === undefined ? RIG : modelRig(models.soldier.arms);
    this.bones = addBones(this.skeleton, this.rig);
    this.mesh.skeleton = this.skeleton;
    if (models !== undefined) {
      this.hold(models);
    }
  }

  /**
   * Closes his hands on what he carries (M3c): his gun is fixed in them while he
   * lives, so his arms are turned once, here, and move with `arms` after that.
   */
  private hold(models: SoldierModels): void {
    const held = heldArms(models.soldier.arms, models.guns, this.faction, this.kit);
    for (const side of ARM_SIDES) {
      const angles = held[side];
      if (angles !== undefined) {
        this.turn(`arm-${side}`, ...angles.arm);
        this.turn(`forearm-${side}`, ...angles.forearm);
        this.turn(`hand-${side}`, ...angles.hand);
      }
    }
  }

  /** How far (u) his gun is below where he'd hold it standing: shots are drawn from there. */
  get gunDrop(): number {
    return this.joints?.gunDrop ?? 0;
  }

  /** How far (u) his gun from the weapon pack is above the sim's hold height (M4); 0 for one built in code. */
  get gunLift(): number {
    return this.models === undefined ? 0 : gunLiftOf(this.models.guns, this.faction, this.kit);
  }

  /** Stands him as `pose` says, his gun turned `swing` rad (right) off his facing, as the sim turns it. */
  pose(pose: SoldierPose, swing = 0): void {
    this.root.position = toBabylonPosition(pose.position);
    this.root.rotation.y = toBabylonRotationY(pose.heading);
    const joints = bodyJoints(pose, this.kit);
    this.joints = { ...joints, arms: { ...joints.arms, yaw: joints.arms.yaw + swing } };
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
    look.diffuseTexture = this.material.diffuseTexture;
    this.mesh.material = look;
    const facing = this.root.rotation.y;
    const { seed, cause, push } = death;
    const fall = chooseFall(death, facing, this.isDown);
    const turn = fall.facing === undefined ? 0 : angleDelta(facing, push + fall.facing);
    const from = this.angles();
    const outline = this.outline();
    const made = momentsOf(fall, from, Math.floor(seed / 6) % 2 === 1);
    const moments = made.map((moment, i) =>
      i === made.length - 1
        ? { ...moment, pose: layOut(limpArms(moment.pose, outline), outline, seed) }
        : moment,
    );
    const loose = new LooseBody(from, outline, cause, seed);
    // Lying down, he is drawn back from where his feet stood.
    const back = Vec2.fromHeading(facing).scale(this.joints?.back ?? 0);
    const start = this.root.position.add(toBabylonPosition(back));
    const way = toBabylonPosition(Vec2.fromHeading(push));
    const lying = moments.at(-1)?.pose ?? from;
    const landed = start.add(way.scale(flight(fall, Infinity).along));
    const slide = toBabylonPosition(
      death.probe === undefined
        ? Vec2.ZERO
        : clearOfCover(
            new Vec2(start.x, start.z),
            limbEnds(lying, landed, facing + turn, this.rig),
            death.probe,
          ),
    );
    const model =
      this.models === undefined
        ? undefined
        : buildModelGun(this.scene, this.models.guns, this.faction, this.kit);
    const dropped = buildGun(this.scene, this.kit, model);
    const gun = new DroppedGun(this.scene, dropped, look, start, facing, death);
    this.bones.get('gun')?.setScale(new Vector3(0, 0, 0));
    const settled = moments.at(-1)?.at ?? 0;
    // The body built in code (`?body=shapes`) falls as before: the corpse's shapes are the model's.
    const physics = this.models === undefined ? undefined : death.ragdoll;
    const arms = this.models?.soldier.arms;
    const frames = fallFrames({ fall, moments, outline, start, facing, turn, way, slide });
    // Limp at the hit, or a burning man runs or flails first and goes limp mid-fall.
    const limpAt = fall.limpAt ?? 0;
    const goLimp = (age: number): Ragdoll | undefined =>
      arms &&
      physics?.add({
        rig: this.rig,
        parts: ragdollParts(this.rig, arms, this.kit),
        fall: (after) => frames(after + age),
        ...(age > 0 ? { carried: true } : launch(death, new Vec2(start.x, start.z))),
        jerk: (joint) =>
          new Vector3(wobble(seed, joint, 0), wobble(seed, joint, 1), wobble(seed, joint, 2)).scale(
            JERK[cause],
          ),
      });
    let ragdoll = limpAt > 0 ? undefined : goLimp(0);
    let resting = false;
    this.down = (seconds) => {
      this.downFor += seconds;
      const age = this.downFor;
      const opacity = bodyOpacity(age, this.leftAt);
      if (opacity === undefined) {
        this.down = undefined;
        if (ragdoll !== undefined) {
          physics?.remove(ragdoll);
        }
        gun.dispose();
        this.dispose();
        look.dispose();
        return false;
      }
      look.alpha = opacity;
      gun.update(age);
      if (this.fire !== undefined) {
        this.fire.burn(seconds, look);
      }
      if (ragdoll === undefined && physics !== undefined && age >= limpAt) {
        ragdoll = goLimp(age);
      }
      if (ragdoll !== undefined && physics !== undefined) {
        resting = this.limp(ragdoll, physics.alpha, resting);
      } else if (!resting) {
        this.lie(loose.follow(limpPose(moments, age), Math.min(seconds, 0.1)));
        const { along, up } = flight(fall, age);
        this.root.rotation.y = facing + turn * Math.min(1, age / Math.min(0.5, settled * 0.6));
        const slid = slide.scale(Math.min(1, age / Math.max(0.2, settled)));
        this.root.position = start.add(way.scale(along)).add(slid);
        // Whatever of him is lowest touches the floor, however his limbs lie.
        this.root.position.y = up + CLEAR - this.lowest();
        resting = age >= settled + SETTLING;
      }
      return true;
    };
  }

  /**
   * Moves his fall on, or his lying and fading, by `seconds`: the renderer's
   * frame time, so a pause holds him where he is (S4). False once he is gone,
   * or if he never fell.
   */
  advance(seconds: number): boolean {
    return this.down?.(seconds) ?? false;
  }

  /**
   * Drawn as his corpse lies this frame (ragdoll plan R1b). Once it is still,
   * he is lowered or raised so his mesh, not the shapes he fell as, just
   * clears the floor; he is left be until something wakes it (cover breaking
   * under him). True while he lies still.
   */
  private limp(ragdoll: Ragdoll, alpha: number, still: boolean): boolean {
    if (still && ragdoll.asleep) {
      return true;
    }
    const { at, turns } = ragdoll.drawn(alpha);
    this.root.rotation.set(0, 0, 0);
    this.root.position.copyFrom(at);
    this.place('body', Vector3.Zero());
    for (const [joint, turn] of turns) {
      const bone = this.bones.get(joint);
      if (bone !== undefined) {
        bone.rotationQuaternion = turn;
      }
    }
    if (!ragdoll.asleep) {
      return false;
    }
    const lowest = at.y + this.lowest();
    if (Math.abs(lowest - CLEAR) < ON_THE_FLOOR) {
      this.root.position.y += CLEAR - lowest;
    }
    return true;
  }

  /**
   * Fallen, he lies until told to go (P11): then he fades, or with `at once`,
   * is gone next frame. Asked again, nothing changes.
   */
  leave(atOnce = false): void {
    if (atOnce) {
      this.leftAt = Number.NEGATIVE_INFINITY;
      return;
    }
    this.leftAt ??= this.downFor;
  }

  /** Told to go, and fading. */
  get leaving(): boolean {
    return this.leftAt !== undefined;
  }

  /** From now on he burns by himself, dying down; for one who falls alight. */
  catchFire(): void {
    this.fire = new BodyFire();
  }

  /** How strongly he is burning after his death, 0 … 1. */
  get alight(): number {
    return this.root.isDisposed() ? 0 : (this.fire?.strength ?? 0);
  }

  /** Places on him (world space) flames can start from, as he lies or stands this frame. */
  flamePoints(): Vector3[] {
    if (this.root.isDisposed()) {
      return [];
    }
    const placed = placeJoints(this.angles(), this.bones.get('body')?.position, this.rig);
    const world = this.root.computeWorldMatrix(true);
    return FLAMES.flatMap(([joint, x, y, z]) => {
      const at = placed.get(joint);
      return at === undefined
        ? []
        : [Vector3.TransformCoordinates(new Vector3(x, y, z), at.multiply(world))];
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

  private outline(): Outline {
    return outlineOf(
      this.mesh.getVerticesData(VertexBuffer.PositionKind) ?? [],
      this.mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [],
      this.rig,
    );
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

function addBones(skeleton: Skeleton, rig: Rig): ReadonlyMap<Joint, Bone> {
  const bones = new Map<Joint, Bone>();
  for (const joint of JOINTS) {
    const { on, at } = rig[joint];
    const parent = on === undefined ? null : (bones.get(on) ?? null);
    bones.set(joint, new Bone(joint, skeleton, parent, Matrix.Translation(...at)));
  }
  return bones;
}

/** Ends of him that reach furthest when he lies: head, hands, knees, feet. */
const ENDS: readonly (readonly [Joint, number, number, number])[] = [
  ['head', 0, 0.12, 0],
  ['chest', 0, 0.22, 0],
  ['hand-left', 0, 0, 0],
  ['hand-right', 0, 0, 0],
  ['shin-left', 0, 0, 0],
  ['shin-right', 0, 0, 0],
  ['foot-left', 0, -0.03, 0.1],
  ['foot-right', 0, -0.03, 0.1],
];

/** Where the ends of him are on the floor, lying in `pose` at `at`, turned to `heading`. */
function limbEnds(
  pose: Readonly<Record<Joint, Angles>>,
  at: Vector3,
  heading: number,
  rig: Rig,
): Vec2[] {
  const placed = placeJoints(pose, Vector3.Zero(), rig);
  const forward = Vec2.fromHeading(heading);
  const right = Vec2.fromHeading(heading + Math.PI / 2);
  return ENDS.flatMap(([joint, x, y, z]) => {
    const m = placed.get(joint);
    if (m === undefined) {
      return [];
    }
    const local = Vector3.TransformCoordinates(new Vector3(x, y, z), m);
    return [new Vec2(at.x, at.z).add(right.scale(local.x)).add(forward.scale(local.z))];
  });
}
