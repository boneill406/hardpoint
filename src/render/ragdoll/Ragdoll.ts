import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type * as Rapier3d from '@dimforge/rapier3d-compat';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { clamp } from '../../sim/core/scalar';
import type { Corpse } from './CorpseWorld';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { type FullPose, placeJoints, type Rig } from '../views/infantry/rig';
import { type Joint, JOINTS } from '../views/infantry/soldierBody';
import {
  hingeAngle,
  jointAngles,
  type Link,
  type Part,
  type PieceShape,
  type Range,
} from './ragdollParts';

/** The physics module, loaded when corpses first need it. */
export type Rapier = typeof Rapier3d;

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
  /** The fall he goes into, `age` seconds after the hit: it leads him until he goes limp. */
  readonly fall: (age: number) => FallFrame;
  /** Seconds the fall holds him before he goes limp (`holdFor`: until about the start of his last drop). */
  readonly hold: number;
  /** Seconds until the fall's last pose: his slack joints lean toward it until then. */
  readonly settles: number;
  /** How fast (rad/s, world) the hit sets each part turning. */
  readonly jerk: (joint: Joint) => Vector3;
  /**
   * Spike (`?ragdoll=pure`): limp from the hit, no hand-made fall. The hit's
   * push (u/s, world), given in full to the top of him and less lower down,
   * so he topples rather than slides.
   */
  readonly kick?: Vector3;
  /**
   * Spike (`?ragdoll=jolt`): he goes limp partway through `fall` (a burning
   * man's run), so each part starts with the fall's motion at that moment:
   * from `fall(-RAGDOLL_STEP)` to `fall(0)`.
   */
  readonly carried?: boolean;
}

/** How he is drawn: where his figure's root goes, and every joint's turn against its parent. */
export interface RagdollPose {
  readonly at: Vector3;
  readonly turns: ReadonlyMap<Joint, Quaternion>;
}

/**
 * How long a fall holds him (s) before he goes limp: until about `before` its
 * end, the start of his last drop. Most falls pause on the way (on his knees,
 * doubled over, reeling); let go there he would only crumple where he knelt.
 */
const HOLD = { before: 0.25, least: 0.15, spread: 0.08 } as const;

/**
 * How long the fall that takes `settles` seconds holds him: a little different
 * for each man (`seed`), and never past its end (one over in a moment, knocked
 * flat, is let go lying).
 */
export function holdFor(settles: number, seed: number): number {
  const wobble = (Math.abs(Math.round(seed)) % 11) / 10 - 0.5;
  return Math.min(settles, Math.max(HOLD.least, settles - HOLD.before + wobble * HOLD.spread));
}

/** Collision groups: parts of the dead touch the arena, never each other. */
const SCENERY = 0x0001;
const PARTS = 0x0002;
export const RAGDOLL_GROUPS = {
  scenery: (SCENERY << 16) | PARTS,
  part: (PARTS << 16) | SCENERY,
} as const;

/**
 * His joints' motors (acceleration-based: stiffness 1/s², damping 1/s): held
 * firmly to the fall at first, then gone slack, with some damping left so his
 * limbs settle instead of swinging on (Brendan, P7: "floppy or twitchy").
 */
const HELD = { stiffness: 900, damping: 60 } as const;
const SLACK = { stiffness: 10, damping: 3 } as const;
/** Seconds over which his joints go from held to slack, once the fall lets go. */
const LOOSENING = 0.35;
/** How a corpse touches the floor and slows: grippy, hardly bouncing, a little drag. */
const SURFACE = { friction: 0.8, restitution: 0.02 } as const;
const DAMPING = { linear: 0.05, angular: 0.2 } as const;
/** Limp from the hit (`kick`): his joints only resist moving (1/s), like a dead man's muscles. */
const JOINT_FRICTION = 4;
/**
 * How high (u) the kick is given in full: his hips, so all above them moves as
 * one (given more, his head would snap back); below them, less, down to none
 * at the floor.
 */
const KICK_TOP = 0.46;
/**
 * Moving slower than this (u/s, rad/s) for `seconds`, he has come to rest and
 * sleeps. Judged over at least `least` seconds: a part lying on the floor
 * shivers up to half a degree a step, more than one step's worth of `spin`.
 */
const STILL = { speed: 0.02, spin: 0.15, seconds: 0.5, least: 0.2 } as const;
/** However he lies, he sleeps once awake this long (s): nothing twitches forever. */
const LONGEST = 8;
/** Limits widen this far (rad) past a pose he is already in, so the joint doesn't snap. */
const LIMIT_MARGIN = 0.05;

export interface Placement {
  at: Vector3;
  turn: Quaternion;
}

interface Body {
  readonly part: Part;
  readonly body: Rapier3d.RigidBody;
  /** To the part it hangs from, made when the fall lets him go (Rapier works joints between still parts too). */
  joint: Rapier3d.ImpulseJoint | undefined;
  /** How far that joint turns, axis by axis, as it was made. */
  limits: readonly Range[];
  previous: Placement;
  now: Placement;
}

/**
 * One soldier's corpse (ragdoll plan R1): a body per part, joined with limits.
 * For `hold` seconds every part is where the hand-made fall puts it, so he
 * goes down the way it means; then each part carries on as it was moving and
 * everything is physics, his joints pulled toward the rest of the fall and
 * going slack, until he lies still and sleeps. Cosmetic: nothing in the sim
 * sees him.
 */
export class Ragdoll implements Corpse {
  private readonly bodies = new Map<Joint, Body>();
  /** Turns of the bones that have no body of their own (the shoulders, hands, feet), as he was hit. */
  private readonly kept = new Map<Joint, Quaternion>();
  private steps = 0;
  private still = 0;
  /** Where each part was when he last moved: stillness is judged against it, not step by step. */
  private stillFrom = new Map<Joint, Placement>();
  /** Steps taken when he last woke (cover taken from under him): `LONGEST` counts from there. */
  private woke = 0;
  /** At rest: his bodies are out of the physics until `wake`. */
  private resting = false;
  private led = true;
  private removed = false;
  private last: RagdollPose | undefined;

  constructor(
    private readonly rapier: Rapier,
    private readonly world: Rapier3d.World,
    private readonly start: RagdollStart,
  ) {
    const first = start.fall(0);
    const placed = placedIn(first, start.rig);
    for (const joint of JOINTS) {
      const [pitch, yaw, roll] = first.pose[joint];
      this.kept.set(joint, Quaternion.RotationYawPitchRoll(yaw, pitch, roll));
    }
    for (const part of start.parts) {
      this.bodies.set(part.joint, this.build(part, placed));
    }
    if (start.kick === undefined) {
      this.drive(0);
    } else {
      this.limpFrom(placed, first.pose, start.kick);
    }
  }

  /** Seconds since he was hit, in steps taken. */
  get age(): number {
    return this.steps * RAGDOLL_STEP;
  }

  /** At rest (or gone): nothing about him changes until he is woken. */
  get asleep(): boolean {
    return this.removed || this.resting;
  }

  /** Before the world steps: the fall leads his parts and joints, or they slacken. */
  beforeStep(): void {
    if (this.asleep) {
      return;
    }
    this.drive(this.age + RAGDOLL_STEP);
  }

  /** After the world steps: where each part is now, and whether he has come to rest. */
  afterStep(): void {
    if (this.removed) {
      return;
    }
    this.steps += 1;
    let moving = false;
    for (const entry of this.bodies.values()) {
      entry.previous = entry.now;
      entry.now = placementOf(entry.body);
      const from = this.stillFrom.get(entry.part.joint);
      moving ||= from === undefined || isMoving(from, entry.now, this.still + RAGDOLL_STEP);
    }
    this.still = moving ? 0 : this.still + RAGDOLL_STEP;
    if (moving) {
      for (const { part, now } of this.bodies.values()) {
        this.stillFrom.set(part.joint, now);
      }
    }
    const limp = !this.led && this.age > this.start.hold + LOOSENING;
    const awake = (this.steps - this.woke) * RAGDOLL_STEP;
    if ((limp && this.still >= STILL.seconds) || awake >= LONGEST) {
      this.sleep();
    }
  }

  /**
   * Puts him to rest where he is (still, or the world's cap on how many move
   * at once): his bodies leave the physics, costing nothing. Rapier's own
   * sleep isn't used: forced on bodies that may not sleep by themselves, it
   * dropped another corpse's contacts with the floor (0.21).
   */
  sleep(): void {
    if (this.asleep || this.led) {
      return;
    }
    for (const entry of this.bodies.values()) {
      entry.body.setEnabled(false);
      entry.previous = entry.now;
    }
    this.resting = true;
  }

  /** Back into the physics, as he lay (the cover he lay against is gone). */
  wake(): void {
    if (this.removed || !this.resting) {
      return;
    }
    for (const { body } of this.bodies.values()) {
      body.setEnabled(true);
      body.wakeUp();
    }
    this.resting = false;
    this.woke = this.steps;
    this.still = 0;
  }

  /** Whether any part of him is within `reach` (u) of the box `box` of footprint, turned `heading`, `height` tall. */
  near(box: BoxDef, heading: number, height: number, reach: number): boolean {
    const center = toBabylonPosition(box.center);
    const turn = toBabylonRotationY(heading);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return [...this.bodies.values()].some(({ now }) => {
      const off = now.at.subtract(center);
      // Into the box's own frame: undo its turn about the vertical.
      const across = off.x * cos - off.z * sin;
      const along = off.x * sin + off.z * cos;
      return (
        Math.abs(across) <= box.width / 2 + reach &&
        Math.abs(along) <= box.depth / 2 + reach &&
        now.at.y <= height + reach
      );
    });
  }

  /** How he is drawn `alpha` of the way from the last step to the next. */
  drawn(alpha: number): RagdollPose {
    if (this.removed && this.last !== undefined) {
      return this.last;
    }
    const world = new Map<Joint, Quaternion>();
    const turns = new Map<Joint, Quaternion>();
    let at = Vector3.Zero();
    for (const joint of JOINTS) {
      const parent = this.start.rig[joint].on;
      const above =
        parent === undefined ? Quaternion.Identity() : (world.get(parent) ?? Quaternion.Identity());
      const entry = this.bodies.get(joint);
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

  /** Takes him out of the world (faded, or a new run); safe to ask twice. */
  remove(): void {
    if (this.removed) {
      return;
    }
    this.removed = true;
    for (const { body } of this.bodies.values()) {
      this.world.removeRigidBody(body);
    }
  }

  private build(part: Part, placed: ReadonlyMap<Joint, Matrix>): Body {
    const { rapier, world } = this;
    const frame = placed.get(part.joint) ?? Matrix.Identity();
    const now = decompose(frame);
    // Every part follows the fall until it lets go (`lead`): joint motors alone can't swing a chest, head and arms that fast.
    const body = world.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(now.at.x, now.at.y, now.at.z)
        .setRotation(now.turn)
        .setLinearDamping(DAMPING.linear)
        .setAngularDamping(DAMPING.angular)
        // Rapier would put a limb to sleep at the top of a slow swing: `afterStep` decides when he rests.
        .setCanSleep(false),
    );
    const inverse = Matrix.Invert(frame);
    for (const piece of part.pieces) {
      const bone = placed.get(piece.bone) ?? frame;
      const local = decompose(shapeFrame(piece.shape).multiply(bone).multiply(inverse));
      const collider = shapeOf(rapier, piece.shape)
        .setTranslation(local.at.x, local.at.y, local.at.z)
        .setRotation(local.turn)
        .setMass(piece.mass)
        .setFriction(SURFACE.friction)
        .setRestitution(SURFACE.restitution)
        .setCollisionGroups(RAGDOLL_GROUPS.part);
      world.createCollider(collider, body);
    }
    body.recomputeMassPropertiesFromColliders();
    return { part, body, joint: undefined, limits: [], previous: now, now };
  }

  /**
   * Joins `part` to the part it hangs from, at its bone's pivot, as he is
   * `placed`: limited as a man's joint is, but taking every one of `poses`.
   */
  private link(entry: Body, placed: ReadonlyMap<Joint, Matrix>, poses: readonly FullPose[]): void {
    const { rapier, world } = this;
    const { part, body } = entry;
    const parent = part.on === undefined ? undefined : this.bodies.get(part.on);
    const link = part.link;
    if (parent === undefined || link === undefined || part.on === undefined) {
      return;
    }
    const over = placed.get(part.on) ?? Matrix.Identity();
    const pivot = (placed.get(part.joint) ?? Matrix.Identity()).getTranslation();
    const anchor = Vector3.TransformCoordinates(pivot, Matrix.Invert(over));
    const zero = { x: 0, y: 0, z: 0 };
    const joint =
      link.kind === 'hinge'
        ? world.createImpulseJoint(
            rapier.JointData.revolute(anchor, zero, {
              x: link.axis[0],
              y: link.axis[1],
              z: link.axis[2],
            }),
            parent.body,
            body,
            true,
          )
        : world.createImpulseJoint(
            rapier.JointData.spherical(anchor, zero),
            parent.body,
            body,
            true,
          );
    joint.setContactsEnabled(false);
    if (link.kind === 'ball') {
      // The bone this part hangs from may not be its parent part's (the shoulders): measure from that bone.
      const hangs = this.start.rig[part.joint].on;
      const hangsFrom = hangs === undefined ? over : (placed.get(hangs) ?? over);
      joint.setFrameX1(decompose(hangsFrom.multiply(Matrix.Invert(over))).turn);
    }
    const raw = world.impulseJoints.raw;
    const taken = poses.map((pose) => anglesOf(link, this.turnOf(part.joint, pose)));
    entry.limits = axesOf(link).map((axis, i) => {
      const limits = taken.reduce<Range>(
        (range, angles) => around(range, angles[i] ?? 0),
        limitsOf(link, i),
      );
      raw.jointSetLimits(joint.handle, axis, ...limits);
      raw.jointConfigureMotorModel(joint.handle, axis, ACCELERATION_BASED);
      return limits;
    });
    entry.joint = joint;
  }

  /** The fall `age` in: it places him while it holds him, then pulls his joints toward its pose, held then slack. */
  private drive(age: number): void {
    if (this.start.kick !== undefined) {
      return;
    }
    const { hold, settles } = this.start;
    const through = clamp((age - hold) / LOOSENING, 0, 1);
    // Slack, and the fall made: nothing changes from here (and a motor touched wakes him).
    if (!this.led && through >= 1 && age > Math.max(hold + LOOSENING, settles) + RAGDOLL_STEP) {
      return;
    }
    const frame = this.start.fall(age);
    if (this.led) {
      this.lead(frame, age);
    }
    const eased = through * through * (3 - 2 * through);
    const stiffness = HELD.stiffness + (SLACK.stiffness - HELD.stiffness) * eased;
    const damping = HELD.damping + (SLACK.damping - HELD.damping) * eased;
    for (const entry of this.bodies.values()) {
      this.aim(entry, frame.pose, stiffness, damping);
    }
  }

  /** While the fall holds him every part is where it puts it; when it lets go, each carries on as it was moving. */
  private lead(frame: FallFrame, age: number): void {
    const placed = placedIn(frame, this.start.rig);
    if (age <= this.start.hold) {
      for (const { part, body } of this.bodies.values()) {
        const target = decompose(placed.get(part.joint) ?? frame.root);
        body.setNextKinematicTranslation(target.at);
        body.setNextKinematicRotation(target.turn);
      }
      return;
    }
    this.led = false;
    const was = this.start.fall(age - RAGDOLL_STEP);
    const before = placedIn(was, this.start.rig);
    for (const entry of this.bodies.values()) {
      this.letGo(entry, before, placed, [was.pose, frame.pose]);
    }
  }

  /** Spike: every part goes limp at once, as `placed`, the top of him pushed along `kick`. */
  private limpFrom(placed: ReadonlyMap<Joint, Matrix>, pose: FullPose, kick: Vector3): void {
    this.led = false;
    for (const entry of this.bodies.values()) {
      const { part, body } = entry;
      body.setBodyType(this.rapier.RigidBodyType.Dynamic, true);
      const share = clamp(entry.now.at.y / KICK_TOP, 0, 1);
      body.setLinvel(kick.scale(share), true);
      if (part.on !== undefined) {
        body.setAngvel(this.start.jerk(part.joint), true);
      }
      this.link(entry, placed, [pose]);
      this.aim(entry, pose, 0, JOINT_FRICTION);
    }
  }

  /**
   * `entry`'s part turns to physics, moving as the fall moved it from
   * `before` to `after` (its center's speed, and its spin, plus the hit's
   * jerk), joined to the part it hangs from with limits that take `poses`.
   */
  private letGo(
    entry: Body,
    before: ReadonlyMap<Joint, Matrix>,
    after: ReadonlyMap<Joint, Matrix>,
    poses: readonly FullPose[],
  ): void {
    const { part, body } = entry;
    const from = decompose(before.get(part.joint) ?? Matrix.Identity());
    const to = decompose(after.get(part.joint) ?? Matrix.Identity());
    body.setBodyType(this.rapier.RigidBodyType.Dynamic, true);
    const { x, y, z } = body.localCom();
    const center = new Vector3(x, y, z);
    const was = from.at.add(center.applyRotationQuaternion(from.turn));
    const is = to.at.add(center.applyRotationQuaternion(to.turn));
    const jerk = part.on === undefined ? Vector3.Zero() : this.start.jerk(part.joint);
    body.setLinvel(is.subtract(was).scale(1 / RAGDOLL_STEP), true);
    body.setAngvel(spinBetween(from.turn, to.turn, RAGDOLL_STEP).add(jerk), true);
    this.link(entry, before, poses);
  }

  /**
   * Pulls `entry`'s joint toward its turn in `pose`, kept within its limits:
   * pulled past them (some falls end with limbs flung further than a man's
   * joints go), a limb would press on its stop and creep along the floor.
   */
  private aim(entry: Body, pose: FullPose, stiffness: number, damping: number): void {
    const { joint, part, limits } = entry;
    const link = part.link;
    if (joint === undefined || link === undefined) {
      return;
    }
    const raw = this.world.impulseJoints.raw;
    const angles = anglesOf(link, this.turnOf(part.joint, pose));
    axesOf(link).forEach((axis, i) => {
      const [least, most] = limits[i] ?? [-Math.PI, Math.PI];
      const target = clamp(angles[i] ?? 0, least, most);
      raw.jointConfigureMotor(joint.handle, axis, target, 0, stiffness, damping);
    });
  }

  private turnOf(joint: Joint, pose: FullPose): Quaternion {
    const [pitch, yaw, roll] = pose[joint];
    return Quaternion.RotationYawPitchRoll(yaw, pitch, roll);
  }
}

/*
 * Joints are driven through Rapier's raw joint set: the bindings (0.21) give a
 * ball joint no motor or limit methods (they report it as generic), but the
 * raw set takes both per axis, for every kind of joint.
 */
type RawJoints = Rapier3d.World['impulseJoints']['raw'];
type RawAxis = Parameters<RawJoints['jointSetLimits']>[1];
type RawMotorModel = Parameters<RawJoints['jointConfigureMotorModel']>[2];
/** Rapier's `RawJointAxis` AngX, AngY, AngZ: a hinge turns about its frame's x. */
const ANGULAR: readonly RawAxis[] = [3, 4, 5];
const HINGE: readonly RawAxis[] = [3];
/** Rapier's `RawMotorModel.AccelerationBased`: stiffness and damping alike for light and heavy parts. */
const ACCELERATION_BASED: RawMotorModel = 0;

function axesOf(link: Link): readonly RawAxis[] {
  return link.kind === 'hinge' ? HINGE : ANGULAR;
}

function limitsOf(link: Link, axis: number): Range {
  return link.kind === 'hinge' ? link.limits : (link.limits[axis] ?? [0, 0]);
}

/** A joint's turn as its axes measure it. */
function anglesOf(link: Link, turn: Quaternion): readonly number[] {
  return link.kind === 'hinge' ? [hingeAngle(turn, link.axis)] : jointAngles(turn);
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

function shapeOf(rapier: Rapier, shape: PieceShape): Rapier3d.ColliderDesc {
  if (shape.kind === 'ball') {
    return rapier.ColliderDesc.ball(shape.radius);
  }
  if (shape.kind === 'box') {
    const [x, y, z] = shape.half.map((half) => Math.max(0.001, half - shape.round));
    return rapier.ColliderDesc.roundCuboid(x ?? 0, y ?? 0, z ?? 0, shape.round);
  }
  const length = Vector3.Distance(new Vector3(...shape.from), new Vector3(...shape.to));
  return rapier.ColliderDesc.capsule(length / 2, shape.radius);
}

export function decompose(matrix: Matrix): Placement {
  const at = new Vector3();
  const turn = new Quaternion();
  matrix.decompose(undefined, turn, at);
  return { at, turn };
}

function placementOf(body: Rapier3d.RigidBody): Placement {
  const { x, y, z } = body.translation();
  const rotation = body.rotation();
  return {
    at: new Vector3(x, y, z),
    turn: new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
  };
}

/**
 * Whether a part has gone from `from` to `now`, `seconds` later, faster than
 * `STILL`. Judged by where it went over the time, not by its velocity or by
 * single steps: a part at rest against the floor or a joint's stop shivers a
 * fraction of a degree back and forth, and can carry a velocity the solver
 * takes back each step.
 */
function isMoving(from: Placement, now: Placement, seconds: number): boolean {
  const moved = Vector3.Distance(from.at, now.at);
  const dot = Math.min(1, Math.abs(Quaternion.Dot(from.turn, now.turn)));
  const turned = 2 * Math.acos(dot);
  const window = Math.max(seconds, STILL.least);
  return moved > STILL.speed * window || turned > STILL.spin * window;
}

/** The world spin (rad/s) taking `from` to `to` in `seconds`. */
function spinBetween(from: Quaternion, to: Quaternion, seconds: number): Vector3 {
  let delta = to.multiply(Quaternion.Inverse(from));
  if (delta.w < 0) {
    delta = delta.scale(-1);
  }
  const axis = new Vector3(delta.x, delta.y, delta.z);
  const half = axis.length();
  if (half < 1e-9) {
    return Vector3.Zero();
  }
  const angle = 2 * Math.atan2(half, delta.w);
  return axis.scale(angle / half / seconds);
}

/** `limits`, widened to take in `angle` (a pose he is already in) with a little room. */
function around([least, most]: Range, angle: number): Range {
  return [Math.min(least, angle - LIMIT_MARGIN), Math.max(most, angle + LIMIT_MARGIN)];
}
