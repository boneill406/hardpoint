import { Quaternion, Vector3 } from '@babylonjs/core';
import type JoltModule from 'jolt-physics';
import type { Arena } from '../../sim/arena/Arena';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { Prop } from '../../sim/arena/Prop';
import type { Entity, EntityId } from '../../sim/core/Entity';
import { PROP_HEIGHT } from '../../sim/defs/arenas';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import type { Corpse, CorpseWorld } from './CorpseWorld';
import type { DeathCause } from '../views/infantry/deaths';
import { JoltRagdoll } from './JoltRagdoll';
import { RAGDOLL_STEP, type RagdollStart } from './Ragdoll';

/** The Jolt module, once loaded. */
export type Jolt = typeof JoltModule;

/** Object layers: arena shapes, and the parts of the dead (which touch the arena, never each other). */
export const JOLT_LAYERS = { scenery: 0, corpse: 1 } as const;

/** Gravity (u/s²), as the Rapier world's. */
const GRAVITY = 9.8;
const MOST_STEPS = 4;
const FLOOR_MARGIN = 4;
const SCENERY_FRICTION = 0.8;
/** A part this near (u) cover that goes may have lain on it: he is woken to fall on. */
const LEANING = 0.35;

/**
 * Spike (`?ragdoll=jolt`): the dead fall in Jolt Physics, whose ragdolls have
 * swing-twist joints (a cone and a twist, as a shoulder or hip turns) and
 * settle and sleep by themselves. Same shapes, start and drawing as the Rapier
 * world's pure ragdolls, so only the engine differs. Render only.
 */
export class JoltWorld implements CorpseWorld {
  readonly pure = true;
  /** Shot, and burning: he runs or flails alight first, then goes limp (`Fall.limpAt`). */
  readonly causes: readonly DeathCause[] = ['shot', 'burned'];
  private readonly physics: JoltModule.JoltInterface;
  readonly system: JoltModule.PhysicsSystem;
  readonly bodies: JoltModule.BodyInterface;
  private arena: JoltModule.BodyID[] = [];
  private readonly props = new Map<EntityId, { body: JoltModule.BodyID; prop: Prop }>();
  private ragdolls: JoltRagdoll[] = [];
  private owed = 0;

  /** Loads Jolt (its own chunk, fetched only with `?ragdoll=jolt`) and builds the world. */
  static async load(arena: Arena): Promise<JoltWorld> {
    const { default: init } = await import('jolt-physics');
    const jolt = await init();
    return new JoltWorld(jolt, arena);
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
    this.physics = new jolt.JoltInterface(settings);
    jolt.destroy(settings);
    this.system = this.physics.GetPhysicsSystem();
    this.bodies = this.system.GetBodyInterface();
    this.system.SetGravity(new jolt.Vec3(0, -GRAVITY, 0));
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
      if (!this.props.has(entity.id)) {
        const height = PROP_HEIGHT[entity.kind];
        const body = this.standing(boxOf(entity), entity.transform.heading, height);
        this.props.set(entity.id, { body, prop: entity });
      }
    }
    for (const [id, { body, prop }] of this.props) {
      if (!standing.has(id)) {
        this.destroy(body);
        this.props.delete(id);
        const height = PROP_HEIGHT[prop.kind];
        for (const ragdoll of this.ragdolls) {
          if (ragdoll.near(boxOf(prop), prop.transform.heading, height, LEANING)) {
            ragdoll.wake();
          }
        }
      }
    }
  }

  add(start: RagdollStart): Corpse {
    const ragdoll = new JoltRagdoll(this, start);
    this.ragdolls.push(ragdoll);
    return ragdoll;
  }

  remove(corpse: Corpse): void {
    this.ragdolls.find((other) => other === corpse)?.remove();
    this.ragdolls = this.ragdolls.filter((other) => other !== corpse);
  }

  clear(): void {
    for (const ragdoll of this.ragdolls) {
      ragdoll.remove();
    }
    this.ragdolls = [];
    for (const { body } of this.props.values()) {
      this.destroy(body);
    }
    this.props.clear();
    this.owed = 0;
  }

  step(seconds: number): void {
    this.owed += seconds;
    let steps = Math.floor(this.owed / RAGDOLL_STEP);
    if (steps > MOST_STEPS) {
      this.owed -= (steps - MOST_STEPS) * RAGDOLL_STEP;
      steps = MOST_STEPS;
    }
    for (let i = 0; i < steps; i++) {
      const moving = this.ragdolls.filter((ragdoll) => !ragdoll.asleep);
      if (moving.length === 0) {
        continue;
      }
      this.physics.Step(RAGDOLL_STEP, 1);
      for (const ragdoll of moving) {
        ragdoll.afterStep();
      }
    }
    this.owed -= steps * RAGDOLL_STEP;
  }

  /** A box standing on the floor: `box` its footprint, `heading` its turn, `height` how tall. */
  private standing(box: BoxDef, heading: number, height: number): JoltModule.BodyID {
    const at = toBabylonPosition(box.center);
    return this.fixed(
      new Vector3(at.x, height / 2, at.z),
      new Vector3(box.width / 2, height / 2, box.depth / 2),
      toBabylonRotationY(heading),
    );
  }

  private fixed(center: Vector3, half: Vector3, turn: number): JoltModule.BodyID {
    const { jolt } = this;
    const shape = new jolt.BoxShapeSettings(new jolt.Vec3(half.x, half.y, half.z), 0.02);
    const q = Quaternion.RotationAxis(Vector3.Up(), turn);
    const settings = new jolt.BodyCreationSettings(
      shape.Create().Get(),
      new jolt.RVec3(center.x, center.y, center.z),
      new jolt.Quat(q.x, q.y, q.z, q.w),
      jolt.EMotionType_Static,
      JOLT_LAYERS.scenery,
    );
    settings.mFriction = SCENERY_FRICTION;
    const body = this.bodies.CreateAndAddBody(settings, jolt.EActivation_DontActivate);
    jolt.destroy(settings);
    return body;
  }

  private destroy(body: JoltModule.BodyID): void {
    this.bodies.RemoveBody(body);
    this.bodies.DestroyBody(body);
  }
}

function boxOf(prop: Prop): BoxDef {
  return { center: prop.transform.position, ...prop.size };
}
