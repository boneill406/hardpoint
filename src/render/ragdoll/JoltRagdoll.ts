import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type JoltModule from 'jolt-physics';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { clamp } from '../../sim/core/scalar';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { type Joint, JOINTS } from '../views/infantry/soldierBody';
import type { Corpse } from './CorpseWorld';
import { JOLT_LAYERS, type JoltWorld } from './JoltWorld';
import {
  decompose,
  type Placement,
  placedIn,
  RAGDOLL_STEP,
  type RagdollPose,
  type RagdollStart,
  shapeFrame,
} from './Ragdoll';
import type { Part, PieceShape } from './ragdollParts';

const deg = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * How far each ball joint turns from the pose he was hit in: a cone (its half
 * angles about the joint's sideways axis, `swing`, and about the forward one,
 * `splay`) and a twist about the bone; and how hard it resists turning (N·m).
 */
const SWING_TWIST = {
  chest: { swing: deg(35), splay: deg(25), twist: deg(25), friction: 3 },
  head: { swing: deg(40), splay: deg(30), twist: deg(50), friction: 0.5 },
  thigh: { swing: deg(80), splay: deg(30), twist: deg(25), friction: 2 },
  arm: { swing: deg(80), splay: deg(80), twist: deg(60), friction: 0.6 },
} as const;
/** Hinges (knees, elbows): how far they close from straight, and their friction (N·m). */
const HINGES = {
  shin: { closes: deg(140), friction: 1.5 },
  forearm: { closes: deg(145), friction: 0.4 },
} as const;
/** How a part grips the floor and slows. */
const SURFACE = { friction: 0.8, restitution: 0.02, linear: 0.05, angular: 0.2 } as const;
/** How high (u) the kick is given in full (his hips); below, less, to none at the floor. */
const KICK_TOP = 0.46;
/** However he lies, he sleeps once awake this long (s). */
const LONGEST = 8;
/** A little room past a pose he is already in, so a joint made there doesn't snap. */
const MARGIN = 0.05;

/** Which bone each part's bone points at: its length runs from its pivot to that one's. */
const TOWARD: Partial<Record<Joint, Joint>> = {
  chest: 'head',
  'thigh-left': 'shin-left',
  'shin-left': 'foot-left',
  'thigh-right': 'shin-right',
  'shin-right': 'foot-right',
  'arm-left': 'forearm-left',
  'forearm-left': 'hand-left',
  'arm-right': 'forearm-right',
  'forearm-right': 'hand-right',
};

interface Entry {
  readonly part: Part;
  readonly body: JoltModule.BodyID;
  previous: Placement;
  now: Placement;
}

/** One corpse in Jolt (spike, `?ragdoll=jolt`): limp from the hit, as the Rapier world's pure ones. */
export class JoltRagdoll implements Corpse {
  private readonly ragdoll: JoltModule.Ragdoll;
  private readonly entries: Entry[] = [];
  private readonly kept = new Map<Joint, Quaternion>();
  private steps = 0;
  private woke = 0;
  private removed = false;
  private last: RagdollPose | undefined;

  constructor(
    private readonly world: JoltWorld,
    private readonly start: RagdollStart,
  ) {
    const { jolt } = world;
    const first = start.fall(0);
    const placed = placedIn(first, start.rig);
    for (const joint of JOINTS) {
      const [pitch, yaw, roll] = first.pose[joint];
      this.kept.set(joint, Quaternion.RotationYawPitchRoll(yaw, pitch, roll));
    }
    const settings = new jolt.RagdollSettings();
    const skeleton = new jolt.Skeleton();
    const index = new Map<Joint, number>();
    start.parts.forEach((part, i) => {
      index.set(part.joint, i);
      const parent = part.on === undefined ? -1 : (index.get(part.on) ?? -1);
      skeleton.AddJoint(new jolt.JPHString(part.joint, part.joint.length), parent);
    });
    settings.mSkeleton = skeleton;
    settings.mParts.resize(start.parts.length);
    start.parts.forEach((part, i) => {
      const settingsOf = settings.mParts.at(i);
      this.describe(settingsOf, part, placed);
      if (part.on !== undefined) {
        settingsOf.mToParent = this.joint(part, placed);
      }
    });
    settings.Stabilize();
    settings.CalculateBodyIndexToConstraintIndex();
    settings.CalculateConstraintIndexToBodyIdxPair();
    this.ragdoll = settings.CreateRagdoll(0, 0, world.system);
    this.ragdoll.AddToPhysicsSystem(jolt.EActivation_Activate);
    const kick = start.kick ?? Vector3.Zero();
    const before =
      start.carried === true ? placedIn(start.fall(-RAGDOLL_STEP), start.rig) : undefined;
    start.parts.forEach((part, i) => {
      // Jolt returns a shared temporary: keep a copy of each id.
      const body = new jolt.BodyID(this.ragdoll.GetBodyID(i).GetIndexAndSequenceNumber());
      const now = decompose(placed.get(part.joint) ?? Matrix.Identity());
      this.entries.push({ part, body, previous: now, now });
      const was = before?.get(part.joint);
      const push =
        was === undefined
          ? kick.scale(clamp(now.at.y / KICK_TOP, 0, 1))
          : now.at.subtract(decompose(was).at).scale(1 / RAGDOLL_STEP);
      world.bodies.SetLinearVelocity(body, new jolt.Vec3(push.x, push.y, push.z));
      if (part.on !== undefined) {
        const spin = start.jerk(part.joint);
        world.bodies.SetAngularVelocity(body, new jolt.Vec3(spin.x, spin.y, spin.z));
      }
    });
  }

  get age(): number {
    return this.steps * RAGDOLL_STEP;
  }

  get asleep(): boolean {
    return this.removed || !this.ragdoll.IsActive();
  }

  afterStep(): void {
    if (this.removed) {
      return;
    }
    this.steps += 1;
    for (const entry of this.entries) {
      entry.previous = entry.now;
      entry.now = this.placementOf(entry.body);
    }
    if ((this.steps - this.woke) * RAGDOLL_STEP >= LONGEST) {
      for (const { body } of this.entries) {
        this.world.bodies.DeactivateBody(body);
      }
    }
    if (this.asleep) {
      for (const entry of this.entries) {
        entry.previous = entry.now;
      }
    }
  }

  wake(): void {
    if (this.removed || !this.asleep) {
      return;
    }
    this.ragdoll.Activate();
    this.woke = this.steps;
  }

  /** Whether any part of him is within `reach` (u) of the box `box`, turned `heading`, `height` tall. */
  near(box: BoxDef, heading: number, height: number, reach: number): boolean {
    const center = toBabylonPosition(box.center);
    const turn = toBabylonRotationY(heading);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return this.entries.some(({ now }) => {
      const off = now.at.subtract(center);
      const across = off.x * cos - off.z * sin;
      const along = off.x * sin + off.z * cos;
      return (
        Math.abs(across) <= box.width / 2 + reach &&
        Math.abs(along) <= box.depth / 2 + reach &&
        now.at.y <= height + reach
      );
    });
  }

  drawn(alpha: number): RagdollPose {
    if (this.removed && this.last !== undefined) {
      return this.last;
    }
    const byJoint = new Map(this.entries.map((entry) => [entry.part.joint, entry]));
    const world = new Map<Joint, Quaternion>();
    const turns = new Map<Joint, Quaternion>();
    let at = Vector3.Zero();
    for (const joint of JOINTS) {
      const parent = this.start.rig[joint].on;
      const above =
        parent === undefined ? Quaternion.Identity() : (world.get(parent) ?? Quaternion.Identity());
      const entry = byJoint.get(joint);
      const kept = this.kept.get(joint) ?? Quaternion.Identity();
      const turn =
        entry === undefined
          ? above.multiply(parent === undefined ? Quaternion.Identity() : kept)
          : Quaternion.Slerp(entry.previous.turn, entry.now.turn, alpha);
      world.set(joint, turn);
      turns.set(joint, Quaternion.Inverse(above).multiply(turn));
      if (entry !== undefined && entry.part.on === undefined) {
        const offset = new Vector3(...this.start.rig[joint].at);
        at = Vector3.Lerp(entry.previous.at, entry.now.at, alpha).subtract(offset);
      }
    }
    this.last = { at, turns };
    return this.last;
  }

  remove(): void {
    if (this.removed) {
      return;
    }
    this.removed = true;
    this.ragdoll.RemoveFromPhysicsSystem();
  }

  /** The body of `part` as he stands `placed`: its shapes, weight and surface. */
  private describe(
    settings: JoltModule.RagdollPart,
    part: Part,
    placed: ReadonlyMap<Joint, Matrix>,
  ): void {
    const { jolt } = this.world;
    const frame = placed.get(part.joint) ?? Matrix.Identity();
    const inverse = Matrix.Invert(frame);
    const shapes = part.pieces.map((piece) => {
      const bone = placed.get(piece.bone) ?? frame;
      const local = decompose(shapeFrame(piece.shape).multiply(bone).multiply(inverse));
      return { local, shape: this.shapeOf(piece.shape) };
    });
    let shape: JoltModule.ShapeSettings;
    if (shapes.length === 1 && shapes[0] !== undefined) {
      const { local, shape: only } = shapes[0];
      shape = new jolt.RotatedTranslatedShapeSettings(
        vec(jolt, local.at),
        quat(jolt, local.turn),
        only,
      );
    } else {
      const compound = new jolt.StaticCompoundShapeSettings();
      for (const { local, shape: piece } of shapes) {
        compound.AddShape(vec(jolt, local.at), quat(jolt, local.turn), piece, 0);
      }
      shape = compound;
    }
    settings.SetShape(shape.Create().Get());
    const { at, turn } = decompose(frame);
    settings.mPosition = new jolt.RVec3(at.x, at.y, at.z);
    settings.mRotation = quat(jolt, turn);
    settings.mMotionType = jolt.EMotionType_Dynamic;
    settings.mObjectLayer = JOLT_LAYERS.corpse;
    settings.mFriction = SURFACE.friction;
    settings.mRestitution = SURFACE.restitution;
    settings.mLinearDamping = SURFACE.linear;
    settings.mAngularDamping = SURFACE.angular;
    settings.mOverrideMassProperties = jolt.EOverrideMassProperties_CalculateInertia;
    settings.mMassPropertiesOverride.mMass = part.pieces.reduce(
      (sum, piece) => sum + piece.mass,
      0,
    );
  }

  private shapeOf(shape: PieceShape): JoltModule.ShapeSettings {
    const { jolt } = this.world;
    if (shape.kind === 'ball') {
      return new jolt.SphereShapeSettings(shape.radius);
    }
    if (shape.kind === 'box') {
      const [x, y, z] = shape.half;
      const round = Math.min(shape.round, x * 0.9, y * 0.9, z * 0.9);
      return new jolt.BoxShapeSettings(new jolt.Vec3(x, y, z), round);
    }
    const length = Vector3.Distance(new Vector3(...shape.from), new Vector3(...shape.to));
    return new jolt.CapsuleShapeSettings(length / 2, shape.radius);
  }

  /** The joint `part` hangs by, in the world as he is `placed`: centered on the pose he was hit in. */
  private joint(
    part: Part,
    placed: ReadonlyMap<Joint, Matrix>,
  ): JoltModule.TwoBodyConstraintSettings {
    const { jolt } = this.world;
    const frame = placed.get(part.joint) ?? Matrix.Identity();
    const pivot = frame.getTranslation();
    const toward = TOWARD[part.joint];
    const end = toward === undefined ? undefined : placed.get(toward)?.getTranslation();
    const along =
      end === undefined
        ? Vector3.TransformNormal(Vector3.Up(), frame).normalize()
        : end.subtract(pivot).normalize();
    const over = placed.get(part.on ?? part.joint) ?? frame;
    if (part.link?.kind === 'hinge') {
      const axis = Vector3.TransformNormal(new Vector3(...part.link.axis), frame).normalize();
      const overEnd = over.getTranslation();
      const upper = across(pivot.subtract(overEnd).normalize(), axis);
      const lower = across(along, axis);
      const hinge = HINGES[part.joint.startsWith('shin') ? 'shin' : 'forearm'];
      // Which way about the axis closes him: knees close backward, elbows as the mesh bends (measured).
      const sign = part.joint.startsWith('shin') ? 1 : closingSign(part.link.limits);
      // Jolt counts the angle from where the joint was made: limits from how bent he already is.
      const bent = Math.max(0, sign * signedAngle(upper, lower, axis));
      const [least, most] =
        sign > 0 ? [-bent, hinge.closes - bent] : [-(hinge.closes - bent), bent];
      const settings = new jolt.HingeConstraintSettings();
      settings.mSpace = jolt.EConstraintSpace_WorldSpace;
      settings.mPoint1 = new jolt.RVec3(pivot.x, pivot.y, pivot.z);
      settings.mPoint2 = new jolt.RVec3(pivot.x, pivot.y, pivot.z);
      settings.mHingeAxis1 = vec(jolt, axis);
      settings.mHingeAxis2 = vec(jolt, axis);
      settings.mNormalAxis1 = vec(jolt, upper);
      settings.mNormalAxis2 = vec(jolt, upper);
      settings.mLimitsMin = Math.min(least, 0) - MARGIN;
      settings.mLimitsMax = Math.max(most, 0) + MARGIN;
      settings.mMaxFrictionTorque = hinge.friction;
      return settings;
    }
    const limits = SWING_TWIST[kindOf(part.joint)];
    const sideways = Vector3.TransformNormal(Vector3.Right(), over).normalize();
    const plane = across(sideways, along);
    const settings = new jolt.SwingTwistConstraintSettings();
    settings.mSpace = jolt.EConstraintSpace_WorldSpace;
    settings.mPosition1 = new jolt.RVec3(pivot.x, pivot.y, pivot.z);
    settings.mPosition2 = new jolt.RVec3(pivot.x, pivot.y, pivot.z);
    settings.mTwistAxis1 = vec(jolt, along);
    settings.mTwistAxis2 = vec(jolt, along);
    settings.mPlaneAxis1 = vec(jolt, plane);
    settings.mPlaneAxis2 = vec(jolt, plane);
    settings.mSwingType = jolt.ESwingType_Cone;
    settings.mPlaneHalfConeAngle = limits.swing;
    settings.mNormalHalfConeAngle = limits.splay;
    settings.mTwistMinAngle = -limits.twist;
    settings.mTwistMaxAngle = limits.twist;
    settings.mMaxFrictionTorque = limits.friction;
    return settings;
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

function kindOf(joint: Joint): keyof typeof SWING_TWIST {
  if (joint === 'chest' || joint === 'head') {
    return joint;
  }
  return joint.startsWith('thigh') ? 'thigh' : 'arm';
}

/** The hinge's range from `ragdollParts`: the side it reaches furthest is the side it closes. */
function closingSign([least, most]: readonly [number, number]): number {
  return Math.abs(most) >= Math.abs(least) ? 1 : -1;
}

/** `v` with its part along `axis` taken out, made unit. */
function across(v: Vector3, axis: Vector3): Vector3 {
  const off = v.subtract(axis.scale(Vector3.Dot(v, axis)));
  return off.lengthSquared() < 1e-9 ? Vector3.Forward() : off.normalize();
}

function signedAngle(from: Vector3, to: Vector3, axis: Vector3): number {
  const angle = Math.acos(clamp(Vector3.Dot(from, to), -1, 1));
  return Vector3.Dot(Vector3.Cross(from, to), axis) >= 0 ? angle : -angle;
}

function vec(jolt: JoltWorld['jolt'], v: Vector3): JoltModule.Vec3 {
  return new jolt.Vec3(v.x, v.y, v.z);
}

function quat(jolt: JoltWorld['jolt'], q: Quaternion): JoltModule.Quat {
  return new jolt.Quat(q.x, q.y, q.z, q.w);
}
