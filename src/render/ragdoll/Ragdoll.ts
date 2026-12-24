import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type JoltModule from 'jolt-physics';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { clamp } from '../../sim/core/scalar';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { type FullPose, placeJoints, type Rig } from '../views/infantry/rig';
import { type Joint, JOINTS } from '../views/infantry/soldierBody';
import type { Part, PieceShape } from './ragdollParts';
import { JOLT_LAYERS, type RagdollWorld } from './RagdollWorld';

/** The fixed step (s) every corpse moves in; they are drawn between steps. */
export const RAGDOLL_STEP = 1 / 60;

/** A hand-made fall at one moment: his pose, and where his figure's root is (world, feet level). */
export interface FallFrame {
  readonly pose: FullPose;
  readonly root: Matrix;
}

/** How a soldier's ragdoll starts. */
export interface RagdollStart {
  readonly rig: Rig;
  readonly parts: readonly Part[];
  /** His fall, `age` seconds from the moment he goes limp: `fall(0)` is how he lies then. */
  readonly fall: (age: number) => FallFrame;
  /** How fast (rad/s, world) the hit sets each part turning. */
  readonly jerk: (joint: Joint) => Vector3;
  /**
   * Limp at the hit: its push (u/s, world), given in full to the top of him
   * and less lower down, so he topples rather than slides.
   */
  readonly kick?: Vector3;
  /** Thrown (ragdoll plan R2): a push (u/s, world) given to all of him alike, so he leaves the ground. */
  readonly throw?: Vector3;
  /** All of him turning about his hips (rad/s, world), as one: each part moves and turns to match. */
  readonly tumble?: Vector3;
  /**
   * Limp partway through his fall (a burning man's run, `Fall.limpAt`): each
   * part starts with the fall's motion then, from `fall(-RAGDOLL_STEP)` to `fall(0)`.
   */
  readonly carried?: boolean;
}

/** How he is drawn: where his figure's root goes, and every joint's turn against its parent. */
export interface RagdollPose {
  readonly at: Vector3;
  readonly turns: ReadonlyMap<Joint, Quaternion>;
}

/** Where a body is and how it is turned (world). */
export interface Placement {
  at: Vector3;
  turn: Quaternion;
}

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

/**
 * One dead soldier in Jolt Physics (ragdoll R1b): eleven bodies joined at a
 * man's joints (swing-twist at the shoulders, hips, waist and neck; hinges at
 * the knees and elbows), limp from the moment he goes, and asleep at rest.
 * Render only: the sim never sees him.
 */
export class Ragdoll {
  private readonly ragdoll: JoltModule.Ragdoll;
  private readonly entries: Entry[] = [];
  private readonly kept = new Map<Joint, Quaternion>();
  private steps = 0;
  private woke = 0;
  private removed = false;
  private last: RagdollPose | undefined;

  constructor(
    private readonly world: RagdollWorld,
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
      const name = new jolt.JPHString(part.joint, part.joint.length);
      skeleton.AddJoint(name, parent);
      jolt.destroy(name);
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
    const thrown = start.throw ?? Vector3.Zero();
    const tumble = start.tumble ?? Vector3.Zero();
    const hips = decompose(placed.get('pelvis') ?? Matrix.Identity()).at;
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
          ? kick
              .scale(clamp(now.at.y / KICK_TOP, 0, 1))
              .add(thrown)
              .add(Vector3.Cross(tumble, now.at.subtract(hips)))
          : now.at.subtract(decompose(was).at).scale(1 / RAGDOLL_STEP);
      world.bodies.SetLinearVelocity(body, world.vec(push));
      const spin = part.on === undefined ? Vector3.Zero() : start.jerk(part.joint);
      world.bodies.SetAngularVelocity(body, world.vec(spin.add(tumble)));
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
      this.sleep();
    }
    if (this.asleep) {
      for (const entry of this.entries) {
        entry.previous = entry.now;
      }
    }
  }

  /** Made still where he lies, as if at rest (too many moving at once). */
  sleep(): void {
    if (!this.removed) {
      for (const { body } of this.entries) {
        this.world.bodies.DeactivateBody(body);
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
    // Its bodies go with it.
    const { jolt } = this.world;
    jolt.destroy(this.ragdoll);
    for (const { body } of this.entries) {
      jolt.destroy(body);
    }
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
        this.world.vec(local.at),
        this.world.quat(local.turn),
        only,
      );
    } else {
      const compound = new jolt.StaticCompoundShapeSettings();
      for (const { local, shape: piece } of shapes) {
        compound.AddShape(this.world.vec(local.at), this.world.quat(local.turn), piece, 0);
      }
      shape = compound;
    }
    const made = shape.Create();
    settings.SetShape(made.Get());
    // The part keeps the shape; the settings that made it (and their pieces) can go.
    jolt.destroy(made);
    jolt.destroy(shape);
    const { at, turn } = decompose(frame);
    settings.mPosition = this.world.rvec(at);
    settings.mRotation = this.world.quat(turn);
    settings.mMotionType = jolt.EMotionType_Dynamic;
    settings.mObjectLayer = JOLT_LAYERS.corpse;
    settings.mFriction = SURFACE.friction;
    settings.mRestitution = SURFACE.restitution;
    settings.mLinearDamping = SURFACE.linear;
    settings.mAngularDamping = SURFACE.angular;
    // Thrown by a blast and tumbling (ragdoll plan R2), a hand moves 8 u/s: swept, so it stops at a wall's face.
    settings.mMotionQuality = jolt.EMotionQuality_LinearCast;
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
      return new jolt.BoxShapeSettings(this.world.vec(new Vector3(x, y, z)), round);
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
      settings.mPoint1 = this.world.rvec(pivot);
      settings.mPoint2 = this.world.rvec(pivot);
      settings.mHingeAxis1 = this.world.vec(axis);
      settings.mHingeAxis2 = this.world.vec(axis);
      settings.mNormalAxis1 = this.world.vec(upper);
      settings.mNormalAxis2 = this.world.vec(upper);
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
    settings.mPosition1 = this.world.rvec(pivot);
    settings.mPosition2 = this.world.rvec(pivot);
    settings.mTwistAxis1 = this.world.vec(along);
    settings.mTwistAxis2 = this.world.vec(along);
    settings.mPlaneAxis1 = this.world.vec(plane);
    settings.mPlaneAxis2 = this.world.vec(plane);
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

/** Every bone of him in the world, `frame`'s pose at its root. */
export function placedIn(frame: FallFrame, rig: Rig): Map<Joint, Matrix> {
  const placed = placeJoints(frame.pose, Vector3.Zero(), rig);
  for (const [joint, matrix] of placed) {
    placed.set(joint, matrix.multiply(frame.root));
  }
  return placed;
}

/** A shape's own frame within its bone's: a capsule's middle, turned so its length runs along it. */
export function shapeFrame(shape: PieceShape): Matrix {
  if (shape.kind !== 'capsule') {
    return Matrix.Translation(...shape.center);
  }
  const from = new Vector3(...shape.from);
  const to = new Vector3(...shape.to);
  const turn = new Quaternion();
  Quaternion.FromUnitVectorsToRef(Vector3.Up(), to.subtract(from).normalize(), turn);
  const middle = Vector3.Center(from, to);
  return Matrix.Compose(Vector3.One(), turn, middle);
}

function decompose(matrix: Matrix): Placement {
  const at = new Vector3();
  const turn = new Quaternion();
  matrix.decompose(undefined, turn, at);
  return { at, turn };
}
