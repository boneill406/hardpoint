import { Bone, Matrix, Quaternion, Skeleton, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { RagdollWorld } from '../../ragdoll/RagdollWorld';
import type { ThrownPart } from '../../ragdoll/ThrownPart';
import { WRECK_BONE, type BakedWreck } from './bakeWreck';
import type { DeathDegree } from './deathDegree';
import type { LoosePart } from './looseParts';
import { hullPose, turretSettle, WRECK_MOTION } from './wreckMotion';

/** A thrown part flying in the physics, and the bone it moves. */
interface Flying {
  readonly part: LoosePart;
  readonly body: ThrownPart;
  readonly bone: Bone;
}

/**
 * How a wreck moves as it dies (wrecks plan W3b), on its baked mesh's
 * skeleton: the hull hops on the blast and comes down (`hullJolt`), and each
 * part thrown off flies from where it was (a turret from its ring, a plate
 * from the deck) in the corpses' physics until it rests. With no physics (Jolt
 * not loaded yet) the parts lie where W3a put them; the hull still hops.
 */
export class WreckRig {
  private readonly skeleton: Skeleton;
  private readonly hull: Bone;
  /** A turret left on, coming round from where the live one pointed: its bone and first pose. */
  private readonly turret: { bone: Bone; at: Vector3; turn: Quaternion } | undefined;
  private readonly flying: Flying[] = [];
  /** Bones of what lies on the floor as baked (a thrown track's links; parts, with no physics): they stay put when the wreck is shoved. */
  private readonly lying: Bone[] = [];
  /** The mesh's pose as first placed, what it was baked in. */
  private readonly first: Matrix;
  /** The mesh's pose now (W6: a shoved wreck moves), and its inverse. */
  private at: Matrix;
  private unworld: Matrix;
  private age = 0;
  private settled = false;

  /** `world`: the mesh's pose as first placed (its parts are thrown in the world, read back in its frame). */
  constructor(
    scene: Scene,
    name: string,
    mesh: Mesh,
    baked: BakedWreck,
    private readonly degree: DeathDegree,
    private readonly away: readonly [number, number],
    private readonly reach: number,
    world: Matrix,
    private readonly physics: RagdollWorld | undefined,
  ) {
    this.skeleton = new Skeleton(`${name}-skeleton`, name, scene);
    this.skeleton.useTextureToStoreBoneMatrices = false;
    const bones: Bone[] = [];
    for (let i = 0; i < baked.bones; i++) {
      // The turret rides on the hull, so it hops with it.
      const parent = i === WRECK_BONE.turret ? (bones[WRECK_BONE.hull] ?? null) : null;
      bones.push(new Bone(`${name}-bone-${i}`, this.skeleton, parent, Matrix.Identity()));
    }
    mesh.numBoneInfluencers = 1;
    mesh.skeleton = this.skeleton;
    const hull = bones[WRECK_BONE.hull];
    if (hull === undefined) {
      throw new Error('A wreck has a hull bone');
    }
    this.hull = hull;
    const turretBone = bones[WRECK_BONE.turret];
    if (baked.turret !== undefined && turretBone !== undefined) {
      const at = new Vector3();
      const turn = new Quaternion();
      baked.turret.decompose(new Vector3(), turn, at);
      this.turret = { bone: turretBone, at, turn };
      pose(turretBone, baked.turret);
    } else {
      this.turret = undefined;
    }
    this.first = world.clone();
    this.at = world.clone();
    this.unworld = world.clone().invert();
    const floor = bones[WRECK_BONE.floor];
    if (floor !== undefined) {
      this.lying.push(floor);
    }
    for (const part of baked.parts) {
      const bone = bones[part.bone];
      if (bone === undefined) {
        continue;
      }
      if (physics === undefined) {
        this.lying.push(bone);
      } else {
        this.flying.push({ part, bone, body: physics.throwPart(throwOf(part, world)) });
        pose(bone, part.unplace.multiply(part.start));
      }
    }
  }

  /**
   * One frame; the parts drawn between the physics' last two steps. `world`:
   * the mesh's pose now, which a shove changes; what was thrown off stays where
   * it lies.
   */
  update(seconds: number, world: Matrix): void {
    if (!world.equals(this.at)) {
      this.moveTo(world);
    }
    if (this.settled) {
      return;
    }
    this.age += seconds;
    const hull = hullPose(this.degree, this.age, this.away, this.reach);
    pose(this.hull, hull);
    if (this.turret !== undefined) {
      const { bone, at, turn } = this.turret;
      const come = turretSettle(this.degree, this.age);
      bone.position = Vector3.Lerp(at, Vector3.Zero(), come);
      bone.rotationQuaternion = Quaternion.Slerp(turn, Quaternion.Identity(), come);
    }
    this.poseFlying(this.physics?.alpha ?? 1);
    const turned = this.age > WRECK_MOTION.turretSettle[this.degree];
    const resting = hull.getTranslation().y === 0 && this.age > 0.1 && turned;
    this.settled = resting && this.flying.every(({ body }) => body.asleep);
  }

  /** The wreck shoved (W6): everything off it re-read against where it is now. */
  private moveTo(world: Matrix): void {
    this.at = world.clone();
    this.unworld = world.clone().invert();
    const stay = this.first.multiply(this.unworld);
    for (const bone of this.lying) {
      pose(bone, stay);
    }
    if (this.settled) {
      this.poseFlying(1);
    }
  }

  private poseFlying(alpha: number): void {
    for (const { part, body, bone } of this.flying) {
      const local = body.pose(alpha).multiply(this.unworld);
      pose(bone, part.unplace.multiply(local));
    }
  }

  dispose(): void {
    for (const { body } of this.flying) {
      body.remove();
    }
    this.skeleton.dispose();
  }
}

/** `matrix` (rigid) as a bone's place and turn. */
function pose(bone: Bone, matrix: Matrix): void {
  const scale = new Vector3();
  const turn = new Quaternion();
  const at = new Vector3();
  matrix.decompose(scale, turn, at);
  bone.rotationQuaternion = turn;
  bone.position = at;
}

/** A part's throw in the world, from its throw in the wreck's frame. */
function throwOf(part: LoosePart, world: Matrix): Parameters<RagdollWorld['throwPart']>[0] {
  const start = part.start.multiply(world);
  const scale = new Vector3();
  const rotation = new Quaternion();
  const position = new Vector3();
  start.decompose(scale, rotation, position);
  return {
    half: part.half,
    position,
    rotation,
    velocity: Vector3.TransformNormal(part.velocity, world),
    spin: Vector3.TransformNormal(part.spin, world),
  };
}
