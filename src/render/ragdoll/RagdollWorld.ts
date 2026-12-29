import { Quaternion, Vector3 } from '@babylonjs/core';
import type JoltModule from 'jolt-physics';
import type { Arena } from '../../sim/arena/Arena';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { Prop } from '../../sim/arena/Prop';
import type { Entity, EntityId } from '../../sim/core/Entity';
import type { Transform } from '../../sim/core/Transform';
import { PROP_HEIGHT } from '../../sim/defs/arenas';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { DEATH_CAUSES, type DeathCause } from '../views/infantry/deaths';
import { RAGDOLL_STEP, Ragdoll, type RagdollStart } from './Ragdoll';
import { ThrownPart, type ThrowStart } from './ThrownPart';
import { HULL } from '../views/tank/bodies/hullHeights';

/** The Jolt module, once loaded. */
export type Jolt = typeof JoltModule;

/** Object layers: arena shapes, and the parts of the dead (which touch the arena, never each other). */
export const JOLT_LAYERS = { scenery: 0, corpse: 1 } as const;

/** Gravity (u/s²): about twice a real man's, at his size, so he drops with weight. */
const GRAVITY = 9.8;
/** Most steps in one frame: after a long stall the dead catch up only this far. */
const MOST_STEPS = 4;
/** Most corpses moving at once; past it, those down longest that have landed go still. */
const MOST_AWAKE = 12;
/** Seconds down before a corpse counts as landed (and may be made still). */
const LANDED = 1.5;
/** How far (u) the floor reaches past the walls, for bodies thrown over them. */
const FLOOR_MARGIN = 4;
const SCENERY_FRICTION = 0.8;
/** How far (u) a body may rest inside another before Jolt pushes it out (its default is 0.02). */
const PENETRATION_SLOP = 0.004;
/** A part (his, or a wreck's) this near (u) cover that goes may have lain on it: it is woken to fall on. */
const LEANING = 0.35;
/** A wreck's box, and the pieces knocked off it, in the wreck's own collision group (W7). */
const WRECK_SUBGROUP = { box: 0, piece: 1 } as const;
/**
 * A wreck's box here is as high as its slumped deck (W3b), not the sim's
 * 1.1 u (a lob's cover): corpses and thrown parts lie on what is drawn.
 */
const WRECK_DECK = HULL.bodyBottom + HULL.bodyHeight + HULL.deckThickness - 0.07;

/**
 * The physics the dead fall in (ragdoll R1b, ragdolls, on by default, `?ragdoll=off`) and wrecks throw
 * their parts in (W3b, always): Jolt Physics in the render layer, its own
 * fixed 60 Hz steps drawn between. Corpses and parts touch the floor, the
 * arena's walls and the cover standing now, never each other, the living or
 * tanks. The sim never sees it (ADR-0008).
 */
export class RagdollWorld {
  /** Which deaths fall into it: every one since ragdoll plan R2, thrown as `launch` says; burning, he runs or flails alight first (`Fall.limpAt`). */
  readonly causes: readonly DeathCause[] = DEATH_CAUSES;
  private readonly physics: JoltModule.JoltInterface;
  readonly system: JoltModule.PhysicsSystem;
  readonly bodies: JoltModule.BodyInterface;
  private arena: JoltModule.BodyID[] = [];
  /** Each standing prop's box here, and where it stood when it was last placed (a wreck can be shoved, W6). */
  private readonly props = new Map<
    EntityId,
    { body: JoltModule.BodyID; prop: Prop; placed: Transform }
  >();
  private ragdolls: Ragdoll[] = [];
  /** Parts off wrecks, moving or lying, until their wreck's view goes. */
  private thrown: ThrownPart[] = [];
  /** A wreck's box and the pieces coming off it never meet (W7): sub-groups 0 and 1 of its own group. */
  private readonly pieces: JoltModule.GroupFilterTable;
  private owed = 0;
  /** Values handed to Jolt, which copies them: one each, reused, so nothing is left on its heap. */
  private readonly scratch: { vec: JoltModule.Vec3; rvec: JoltModule.RVec3; quat: JoltModule.Quat };

  /** Loads Jolt (its own chunk, fetched in the background at every start since W3b) and builds the world. */
  static async load(arena: Arena): Promise<RagdollWorld> {
    const { default: init } = await import('jolt-physics');
    const jolt = await init();
    return new RagdollWorld(jolt, arena);
  }

  constructor(
    readonly jolt: Jolt,
    arena: Arena,
  ) {
    const settings = new jolt.JoltSettings();
    const pairs = new jolt.ObjectLayerPairFilterTable(2);
    pairs.EnableCollision(JOLT_LAYERS.scenery, JOLT_LAYERS.corpse);
    const broad = new jolt.BroadPhaseLayerInterfaceTable(2, 2);
    broad.MapObjectToBroadPhaseLayer(JOLT_LAYERS.scenery, new jolt.BroadPhaseLayer(0));
    broad.MapObjectToBroadPhaseLayer(JOLT_LAYERS.corpse, new jolt.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = pairs;
    settings.mBroadPhaseLayerInterface = broad;
    settings.mObjectVsBroadPhaseLayerFilter = new jolt.ObjectVsBroadPhaseLayerFilterTable(
      broad,
      2,
      pairs,
      2,
    );
    this.scratch = { vec: new jolt.Vec3(), rvec: new jolt.RVec3(), quat: new jolt.Quat() };
    this.pieces = new jolt.GroupFilterTable(2);
    this.pieces.DisableCollision(WRECK_SUBGROUP.box, WRECK_SUBGROUP.piece);
    // Jolt frees a filter when the last group holding it goes; this keeps it for the world's life.
    this.pieces.AddRef();
    this.physics = new jolt.JoltInterface(settings);
    jolt.destroy(settings);
    this.system = this.physics.GetPhysicsSystem();
    this.bodies = this.system.GetBodyInterface();
    // Jolt lets bodies rest up to 2 cm into what they lie on; a corpse's mesh then dips into the floor.
    const tuning = this.system.GetPhysicsSettings();
    tuning.mPenetrationSlop = PENETRATION_SLOP;
    this.system.SetPhysicsSettings(tuning);
    this.system.SetGravity(this.vec(new Vector3(0, -GRAVITY, 0)));
    this.setArena(arena);
  }

  get alpha(): number {
    return Math.min(1, this.owed / RAGDOLL_STEP);
  }

  get awake(): number {
    return this.ragdolls.filter((ragdoll) => !ragdoll.asleep).length;
  }

  setArena(arena: Arena): void {
    for (const body of this.arena) {
      this.destroy(body);
    }
    const { halfWidth, halfDepth, def } = arena;
    const reach = def.wall.thickness + FLOOR_MARGIN;
    this.arena = [
      this.fixed(new Vector3(0, -1, 0), new Vector3(halfWidth + reach, 1, halfDepth + reach), 0),
      ...arena.walls.map((wall) => this.standing(wall, 0, def.wall.height)),
    ];
  }

  syncProps(entities: readonly Entity[]): void {
    const standing = new Set<EntityId>();
    for (const entity of entities) {
      if (!(entity instanceof Prop)) {
        continue;
      }
      standing.add(entity.id);
      const known = this.props.get(entity.id);
      if (known === undefined) {
        const height = heightOf(entity);
        const group = entity.kind === 'wreck' ? entity.id : undefined;
        const body = this.standing(boxOf(entity), entity.transform.heading, height, group);
        this.props.set(entity.id, { body, prop: entity, placed: entity.transform });
      } else if (moved(known.placed, entity.transform)) {
        this.move(known.body, entity, known.placed);
        known.placed = entity.transform;
      }
    }
    for (const [id, { body, prop, placed }] of this.props) {
      if (!standing.has(id)) {
        this.destroy(body);
        this.props.delete(id);
        this.wakeNear(prop, placed);
      }
    }
  }

  /** A shoved wreck (W6): its box goes where it is now, and corpses against it, where it was or is, wake. */
  private move(body: JoltModule.BodyID, prop: Prop, was: Transform): void {
    const at = toBabylonPosition(prop.transform.position);
    const turn = Quaternion.RotationAxis(Vector3.Up(), toBabylonRotationY(prop.transform.heading));
    this.bodies.SetPositionAndRotation(
      body,
      this.rvec(new Vector3(at.x, heightOf(prop) / 2, at.z)),
      this.quat(turn),
      this.jolt.EActivation_DontActivate,
    );
    this.wakeNear(prop, was);
    this.wakeNear(prop, prop.transform);
  }

  private wakeNear(prop: Prop, { position, heading }: Transform): void {
    const box = { center: position, ...prop.size };
    for (const ragdoll of this.ragdolls) {
      if (ragdoll.near(box, heading, heightOf(prop), LEANING)) {
        ragdoll.wake();
      }
    }
    for (const part of this.thrown) {
      if (part.near(box, heading, heightOf(prop), LEANING)) {
        part.wake();
      }
    }
  }

  /** A soldier goes limp into the physics, as `start` says. */
  add(start: RagdollStart): Ragdoll {
    const ragdoll = new Ragdoll(this, start);
    this.ragdolls.push(ragdoll);
    return ragdoll;
  }

  /** A part thrown off a wreck flies, as `start` says (W3b). */
  /**
   * A collision group for wreck `id`'s box or for a piece off it (W7), so the
   * two pass through each other; Jolt copies it, so the caller destroys it.
   */
  wreckGroup(id: number, what: keyof typeof WRECK_SUBGROUP): JoltModule.CollisionGroup {
    return new this.jolt.CollisionGroup(this.pieces, id, WRECK_SUBGROUP[what]);
  }

  throwPart(start: ThrowStart): ThrownPart {
    const part = new ThrownPart(this, start);
    this.thrown.push(part);
    return part;
  }

  /** His body faded out: gone from the physics. */
  remove(ragdoll: Ragdoll): void {
    ragdoll.remove();
    this.ragdolls = this.ragdolls.filter((other) => other !== ragdoll);
  }

  clear(): void {
    for (const ragdoll of this.ragdolls) {
      ragdoll.remove();
    }
    this.ragdolls = [];
    for (const part of this.thrown) {
      part.remove();
    }
    this.thrown = [];
    for (const { body } of this.props.values()) {
      this.destroy(body);
    }
    this.props.clear();
    this.owed = 0;
  }

  step(seconds: number): void {
    this.owed += seconds;
    this.thrown = this.thrown.filter((part) => !part.gone);
    let steps = Math.floor(this.owed / RAGDOLL_STEP);
    if (steps > MOST_STEPS) {
      this.owed -= (steps - MOST_STEPS) * RAGDOLL_STEP;
      steps = MOST_STEPS;
    }
    for (let i = 0; i < steps; i++) {
      this.capAwake();
      const moving = this.ragdolls.filter((ragdoll) => !ragdoll.asleep);
      const flying = this.thrown.filter((part) => !part.asleep);
      if (moving.length === 0 && flying.length === 0) {
        continue;
      }
      this.physics.Step(RAGDOLL_STEP, 1);
      for (const ragdoll of moving) {
        ragdoll.afterStep();
      }
      for (const part of flying) {
        part.afterStep();
      }
    }
    this.owed -= steps * RAGDOLL_STEP;
  }

  /** `v` as Jolt's vector, valid until the next call. */
  vec(v: Vector3): JoltModule.Vec3 {
    this.scratch.vec.Set(v.x, v.y, v.z);
    return this.scratch.vec;
  }

  /** `v` as Jolt's position, valid until the next call. */
  rvec(v: Vector3): JoltModule.RVec3 {
    this.scratch.rvec.Set(v.x, v.y, v.z);
    return this.scratch.rvec;
  }

  /** `q` as Jolt's quaternion, valid until the next call. */
  quat(q: Quaternion): JoltModule.Quat {
    this.scratch.quat.Set(q.x, q.y, q.z, q.w);
    return this.scratch.quat;
  }

  /** Past `MOST_AWAKE` moving, those down longest that have landed go still. */
  private capAwake(): void {
    const moving = this.ragdolls.filter((ragdoll) => !ragdoll.asleep);
    let over = moving.length - MOST_AWAKE;
    for (const ragdoll of moving) {
      if (over <= 0) {
        return;
      }
      if (ragdoll.age >= LANDED) {
        ragdoll.sleep();
        over -= 1;
      }
    }
  }

  /** A box standing on the floor: `box` its footprint, `heading` its turn, `height` how tall. */
  private standing(
    box: BoxDef,
    heading: number,
    height: number,
    wreck?: number,
  ): JoltModule.BodyID {
    const at = toBabylonPosition(box.center);
    return this.fixed(
      new Vector3(at.x, height / 2, at.z),
      new Vector3(box.width / 2, height / 2, box.depth / 2),
      toBabylonRotationY(heading),
      wreck,
    );
  }

  private fixed(center: Vector3, half: Vector3, turn: number, wreck?: number): JoltModule.BodyID {
    const { jolt } = this;
    const shape = new jolt.BoxShapeSettings(this.vec(half), 0.02);
    const result = shape.Create();
    const settings = new jolt.BodyCreationSettings(
      result.Get(),
      this.rvec(center),
      this.quat(Quaternion.RotationAxis(Vector3.Up(), turn)),
      jolt.EMotionType_Static,
      JOLT_LAYERS.scenery,
    );
    jolt.destroy(result);
    jolt.destroy(shape);
    settings.mFriction = SCENERY_FRICTION;
    if (wreck !== undefined) {
      const group = this.wreckGroup(wreck, 'box');
      settings.mCollisionGroup = group;
      jolt.destroy(group);
    }
    const made = this.bodies.CreateAndAddBody(settings, jolt.EActivation_DontActivate);
    jolt.destroy(settings);
    // Jolt returns a shared temporary: keep a copy.
    return new jolt.BodyID(made.GetIndexAndSequenceNumber());
  }

  private destroy(body: JoltModule.BodyID): void {
    this.bodies.RemoveBody(body);
    this.bodies.DestroyBody(body);
    this.jolt.destroy(body);
  }
}

function heightOf(prop: Prop): number {
  return prop.kind === 'wreck' ? WRECK_DECK : PROP_HEIGHT[prop.kind];
}

/** Physics hands a wreck a fresh transform every tick; only a real move re-poses its box. */
function moved(was: Transform, now: Transform): boolean {
  return was.position.distanceTo(now.position) > 1e-4 || Math.abs(was.heading - now.heading) > 1e-4;
}

function boxOf(prop: Prop): BoxDef {
  return { center: prop.transform.position, ...prop.size };
}
