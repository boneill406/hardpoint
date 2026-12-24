import { Bone, Matrix, Quaternion, Skeleton, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { RagdollWorld } from '../../ragdoll/RagdollWorld';
import type { ThrownPart } from '../../ragdoll/ThrownPart';
import { WRECK_BONE, type BakedWreck } from './bakeWreck';
import type { DeathDegree } from './deathDegree';
import type { LoosePart } from './looseParts';
import { hullPose } from './wreckMotion';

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
  private readonly flying: Flying[] = [];
  private readonly unworld: Matrix;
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
    const bones = Array.from(
      { length: baked.bones },
      (_, i) => new Bone(`${name}-bone-${i}`, this.skeleton, null, Matrix.Identity()),
    );
    mesh.numBoneInfluencers = 1;
    mesh.skeleton = this.skeleton;
    const hull = bones[WRECK_BONE.hull];
    if (hull === undefined) {
      throw new Error('A wreck has a hull bone');
    }
    this.hull = hull;
    this.unworld = world.clone().invert();
    if (physics === undefined) {
      return;
    }
    for (const part of baked.parts) {
      const bone = bones[part.bone];
      if (bone !== undefined) {
        this.flying.push({ part, bone, body: physics.throwPart(throwOf(part, world)) });
        pose(bone, part.unplace.multiply(part.start));
      }
    }
  }

  /** One frame; the parts drawn between the physics' last two steps. */
  update(seconds: number): void {
    if (this.settled) {
      return;
    }
    this.age += seconds;
    const hull = hullPose(this.degree, this.age, this.away, this.reach);
    pose(this.hull, hull);
    const alpha = this.physics?.alpha ?? 1;
    for (const { part, body, bone } of this.flying) {
      const local = body.pose(alpha).multiply(this.unworld);
      pose(bone, part.unplace.multiply(local));
    }
    const resting = hull.getTranslation().y === 0 && this.age > 0.1;
    this.settled = resting && this.flying.every(({ body }) => body.asleep);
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
