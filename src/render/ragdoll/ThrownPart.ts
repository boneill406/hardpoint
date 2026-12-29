import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type JoltModule from 'jolt-physics';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { nearBox } from './nearBox';
import { RAGDOLL_STEP } from './Ragdoll';
import { JOLT_LAYERS, type RagdollWorld } from './RagdollWorld';

/** How a thrown part is thrown: its box, its pose and speeds as it leaves, all in the world. */
export interface ThrowStart {
  /** Half sizes of its box (u). */
  readonly half: Vector3;
  readonly position: Vector3;
  readonly rotation: Quaternion;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  /** The wreck (its prop's id) it came off while it stands (W7): it passes through that wreck's box. */
  readonly wreck?: number;
}

/** Steel on concrete: grips, barely bounces; a little drag so a spinning plate settles. */
const SURFACE = { friction: 0.7, restitution: 0.15, linear: 0.05, angular: 0.3 } as const;
/** How heavy (per u³): it only sets how parts push corpses, which they never touch. */
const DENSITY = 800;
/** Seconds at most it moves; then it stops where it is. */
const LONGEST = 8;

interface Placement {
  readonly at: Vector3;
  readonly turn: Quaternion;
}

/**
 * One part thrown off a wreck (wrecks plan W3b), a box in the corpses' Jolt
 * world: it touches the arena and the cover standing, never corpses or other
 * parts. Read between steps like a ragdoll's parts; once at rest (or after
 * `LONGEST` s) it leaves the world and keeps its last pose, until what it lay
 * on goes and `wake` drops it from there.
 */
export class ThrownPart {
  private body: JoltModule.BodyID | undefined;
  private previous: Placement;
  private now: Placement;
  private steps = 0;
  /** Taken away for good: its wreck's view is gone. */
  private removed = false;

  constructor(
    private readonly world: RagdollWorld,
    private readonly start: ThrowStart,
  ) {
    this.body = this.create(start);
    this.now = { at: start.position.clone(), turn: start.rotation.clone() };
    this.previous = this.now;
  }

  /** Whether it has stopped (at rest, past its time, or taken away). */
  get asleep(): boolean {
    return this.body === undefined;
  }

  /** Whether it is gone for good, so the world can forget it. */
  get gone(): boolean {
    return this.removed;
  }

  /** What it lay on has gone or moved: it falls on from where it lies. */
  wake(): void {
    if (this.removed || !this.asleep) {
      return;
    }
    this.steps = 0;
    this.body = this.create({
      ...this.start,
      position: this.now.at,
      rotation: this.now.turn,
      velocity: Vector3.Zero(),
      spin: Vector3.Zero(),
    });
  }

  /** Whether it is within `reach` (u) of the box `box`, turned `heading`, `height` tall. */
  near(box: BoxDef, heading: number, height: number, reach: number): boolean {
    return nearBox(this.now.at, box, heading, height, reach + this.start.half.length());
  }

  afterStep(): void {
    const { body } = this;
    if (body === undefined) {
      return;
    }
    this.steps += 1;
    this.previous = this.now;
    this.now = this.placementOf(body);
    if (!this.world.bodies.IsActive(body) || this.steps * RAGDOLL_STEP >= LONGEST) {
      this.previous = this.now;
      this.leaveWorld();
    }
  }

  /** Its pose in the world, `alpha` of the way from the last step to this one. */
  pose(alpha: number): Matrix {
    const at = Vector3.Lerp(this.previous.at, this.now.at, alpha);
    const turn = Quaternion.Slerp(this.previous.turn, this.now.turn, alpha);
    return Matrix.Compose(Vector3.One(), turn, at);
  }

  /** Its wreck's view is gone: out of the physics for good. */
  remove(): void {
    this.removed = true;
    this.leaveWorld();
  }

  /** Out of the physics; its pose stays. */
  private leaveWorld(): void {
    if (this.body !== undefined) {
      this.world.bodies.RemoveBody(this.body);
      this.world.bodies.DestroyBody(this.body);
      this.world.jolt.destroy(this.body);
      this.body = undefined;
    }
  }

  private create(start: ThrowStart): JoltModule.BodyID {
    const { jolt, bodies } = this.world;
    const { half } = start;
    // Jolt's box keeps its corners round by this much; it must be under the thinnest half.
    const round = Math.min(0.02, 0.4 * Math.min(half.x, half.y, half.z));
    const shape = new jolt.BoxShapeSettings(this.world.vec(half), round);
    const made = shape.Create();
    const settings = new jolt.BodyCreationSettings(
      made.Get(),
      this.world.rvec(start.position),
      this.world.quat(start.rotation),
      jolt.EMotionType_Dynamic,
      JOLT_LAYERS.corpse,
    );
    jolt.destroy(made);
    jolt.destroy(shape);
    if (start.wreck !== undefined) {
      const group = this.world.wreckGroup(start.wreck, 'piece');
      settings.mCollisionGroup = group;
      jolt.destroy(group);
    }
    settings.mFriction = SURFACE.friction;
    settings.mRestitution = SURFACE.restitution;
    settings.mLinearDamping = SURFACE.linear;
    settings.mAngularDamping = SURFACE.angular;
    settings.mMotionQuality = jolt.EMotionQuality_LinearCast;
    settings.mOverrideMassProperties = jolt.EOverrideMassProperties_CalculateInertia;
    settings.mMassPropertiesOverride.mMass = DENSITY * 8 * half.x * half.y * half.z;
    const id = bodies.CreateAndAddBody(settings, jolt.EActivation_Activate);
    jolt.destroy(settings);
    // Jolt returns a shared temporary: keep a copy.
    const body = new jolt.BodyID(id.GetIndexAndSequenceNumber());
    bodies.SetLinearVelocity(body, this.world.vec(start.velocity));
    bodies.SetAngularVelocity(body, this.world.vec(start.spin));
    return body;
  }

  private placementOf(body: JoltModule.BodyID): Placement {
    const { bodies } = this.world;
    const p = bodies.GetPosition(body);
    const r = bodies.GetRotation(body);
    return {
      at: new Vector3(p.GetX(), p.GetY(), p.GetZ()),
      turn: new Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()),
    };
  }
}
