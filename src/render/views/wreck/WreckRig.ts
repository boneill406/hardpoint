import { Bone, Matrix, Quaternion, Skeleton, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { RagdollWorld } from '../../ragdoll/RagdollWorld';
import type { ThrownPart } from '../../ragdoll/ThrownPart';
import { WRECK_BONE, type BakedWreck } from './bakeWreck';
import type { DeathDegree } from './deathDegree';
import type { LoosePart } from './looseParts';
import { chunkThrow, nextChunk, type WreckChunk } from './wreckChunks';
import { hullPose, turretSettle, WRECK_MOTION } from './wreckMotion';

/** A thrown part (or a chunk knocked off, W7) flying in the physics, and the bone it moves. */
interface Flying {
  /** Baked vertex → its body's frame (`LoosePart.unplace`). */
  readonly unplace: Matrix;
  readonly body: ThrownPart;
  readonly bone: Bone;
}

/** A chunk still on the wreck (W7): it rides the hull, or the turret. */
interface Attached {
  readonly index: number;
  readonly chunk: WreckChunk;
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
  /** What is still on it (W7), and what has come off. */
  private readonly chunks: readonly WreckChunk[];
  private attached: Attached[] = [];
  private readonly gone = new Set<number>();
  /** The hull's and the turret's poses as last drawn (mesh frame; the turret's on the hull's). */
  private hullNow = Matrix.Identity();
  private turretNow = Matrix.Identity();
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
    /** Its prop's id: its chunks and its box in the physics ignore each other (W7). */
    private readonly group: number,
    private readonly id: number,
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
      this.turretNow = baked.turret.clone();
    } else {
      this.turret = undefined;
    }
    this.chunks = baked.chunks;
    this.attached = baked.chunks.flatMap((chunk, index) => {
      const bone = bones[chunk.bone];
      return bone === undefined ? [] : [{ index, chunk, bone }];
    });
    this.poseAttached();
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
        const body = physics.throwPart(throwOf(part, world));
        this.flying.push({ unplace: part.unplace, bone, body });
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
    // At rest, unless a part it threw off has been woken: what that lay on has gone.
    if (this.settled && this.flying.every(({ body }) => body.asleep)) {
      return;
    }
    this.age += seconds;
    const hull = hullPose(this.degree, this.age, this.away, this.reach);
    pose(this.hull, hull);
    this.hullNow = hull;
    if (this.turret !== undefined) {
      const { bone, at, turn } = this.turret;
      const come = turretSettle(this.degree, this.age);
      bone.position = Vector3.Lerp(at, Vector3.Zero(), come);
      bone.rotationQuaternion = Quaternion.Slerp(turn, Quaternion.Identity(), come);
      this.turretNow = Matrix.Compose(Vector3.One(), bone.rotationQuaternion, bone.position);
    }
    this.poseAttached();
    this.poseFlying(this.physics?.alpha ?? 1);
    const turned = this.age > WRECK_MOTION.turretSettle[this.degree];
    const resting = hull.getTranslation().y === 0 && this.age > 0.1 && turned;
    this.settled = resting && this.flying.every(({ body }) => body.asleep);
  }

  /** How many chunks are still on it (W7). */
  get chunksLeft(): number {
    return this.attached.length;
  }

  /**
   * Knocks `count` chunks off (W7), the next to go each time (`nextChunk`),
   * thrown away from `hit` (mesh frame); `apart`: the wreck is falling apart,
   * so harder. False with no physics to throw them in (they stay on).
   */
  knockOff(count: number, hit: Vector3, apart: boolean): boolean {
    if (this.physics === undefined) {
      return false;
    }
    for (let i = 0; i < count; i++) {
      const index = nextChunk(this.chunks, this.gone, hit);
      if (index === undefined) {
        break;
      }
      this.throwChunk(index, hit, apart, this.physics);
    }
    return true;
  }

  private throwChunk(index: number, hit: Vector3, apart: boolean, physics: RagdollWorld): void {
    const attached = this.attached.find((each) => each.index === index);
    this.gone.add(index);
    if (attached === undefined) {
      return;
    }
    this.attached = this.attached.filter((each) => each !== attached);
    const { chunk, bone } = attached;
    const onWreck = chunk.baked.multiply(this.carrierOf(chunk));
    const { velocity, spin } = chunkThrow(onWreck.getTranslation(), hit, apart, this.id, index);
    const start = onWreck.multiply(this.at);
    const scale = new Vector3();
    const rotation = new Quaternion();
    const position = new Vector3();
    start.decompose(scale, rotation, position);
    const body = physics.throwPart({
      half: chunk.half,
      position,
      rotation,
      velocity: Vector3.TransformNormal(velocity, this.at),
      spin: Vector3.TransformNormal(spin, this.at),
      wreck: this.group,
    });
    this.flying.push({ unplace: chunk.unplace, bone, body });
    this.settled = false;
  }

  /** What a chunk rides: the hull, or the turret on it (mesh frame). */
  private carrierOf(chunk: WreckChunk): Matrix {
    return chunk.onTurret ? this.turretNow.multiply(this.hullNow) : this.hullNow;
  }

  private poseAttached(): void {
    for (const { chunk, bone } of this.attached) {
      pose(bone, this.carrierOf(chunk));
    }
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
    for (const { unplace, body, bone } of this.flying) {
      const local = body.pose(alpha).multiply(this.unworld);
      pose(bone, unplace.multiply(local));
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
