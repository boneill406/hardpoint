import { Quaternion, Vector3 } from '@babylonjs/core';
import type * as Rapier3d from '@dimforge/rapier3d-compat';
import type { Arena } from '../../sim/arena/Arena';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { Prop } from '../../sim/arena/Prop';
import type { Entity, EntityId } from '../../sim/core/Entity';
import { PROP_HEIGHT } from '../../sim/defs/arenas';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import type { Corpse, CorpseWorld } from './CorpseWorld';
import type { DeathCause } from '../views/infantry/deaths';
import { RAGDOLL_GROUPS, RAGDOLL_STEP, Ragdoll, type Rapier, type RagdollStart } from './Ragdoll';

/** Which deaths fall into the physics: R1 is a spike on one kind (shots); R2 brings the rest. */
export const RAGDOLL_CAUSES: readonly DeathCause[] = ['shot'];

/** Gravity (u/s²): about twice a real man's, at his size, so he drops with weight. */
const GRAVITY = 9.8;
/** The most steps one frame takes; a longer frame (a hidden tab) drops the rest of its time. */
const MOST_STEPS = 4;
/** At most this many corpses move at once; past it, the longest-fallen that has landed goes still. */
const MOST_AWAKE = 12;
/** Seconds after which a corpse has landed, so stilling it doesn't freeze him mid-fall. */
const LANDED = 1.5;
/** How far (u) the floor runs on past the walls. */
const FLOOR_MARGIN = 4;
/** How a corpse grips cover and the floor. */
const SCENERY_FRICTION = 0.8;
/** A part this near (u) cover that goes may have lain on it: he is woken to fall on. */
const LEANING = 0.35;

/**
 * The physics the dead fall in (ragdoll plan R1; Rapier 3D, render layer only,
 * approved 2026-12-17): the floor, the arena's walls and the cover standing
 * now, as fixed shapes, and every corpse still on the field. It steps at a
 * fixed 60 Hz, however fast frames come, and is drawn between steps. One per
 * game: a new run clears it, a new arena rebuilds its walls. Nothing here
 * reaches the sim: corpses block nothing.
 */
export class RagdollWorld implements CorpseWorld {
  readonly causes = RAGDOLL_CAUSES;
  private readonly world: Rapier3d.World;
  private arena: Rapier3d.Collider[] = [];
  private readonly props = new Map<EntityId, { collider: Rapier3d.Collider; prop: Prop }>();
  private ragdolls: Ragdoll[] = [];
  /** Time owed to the physics (s): under a step, it is how far between steps to draw. */
  private owed = 0;

  /** Loads Rapier 3D (its own chunk, fetched only when corpses need physics) and builds the world. */
  static async load(arena: Arena, pure = false): Promise<RagdollWorld> {
    const rapier = await import('@dimforge/rapier3d-compat');
    await rapier.init();
    return new RagdollWorld(rapier, arena, pure);
  }

  constructor(
    private readonly rapier: Rapier,
    arena: Arena,
    /** Spike: the dead go limp at the hit, with no hand-made fall first (`?ragdoll=pure`). */
    readonly pure = false,
  ) {
    this.world = new rapier.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = RAGDOLL_STEP;
    this.setArena(arena);
  }

  /** How far (0 … 1) from the last step to the next to draw them this frame. */
  get alpha(): number {
    return Math.min(1, this.owed / RAGDOLL_STEP);
  }

  /** How many corpses are moving (for tests and the frame budget). */
  get awake(): number {
    return this.ragdolls.filter((ragdoll) => !ragdoll.asleep).length;
  }

  /** The floor and walls of `arena`, replacing any before. */
  setArena(arena: Arena): void {
    for (const collider of this.arena) {
      this.world.removeCollider(collider, true);
    }
    const { halfWidth, halfDepth, def } = arena;
    const floor = this.rapier.ColliderDesc.cuboid(
      halfWidth + def.wall.thickness + FLOOR_MARGIN,
      1,
      halfDepth + def.wall.thickness + FLOOR_MARGIN,
    ).setTranslation(0, -1, 0);
    this.arena = [
      this.fixed(floor),
      ...arena.walls.map((wall) => this.fixed(this.boxOf(wall, 0, def.wall.height))),
    ];
  }

  /** Cover that came or went since last frame (a crate broken, a door opened, a barricade placed). */
  syncProps(entities: readonly Entity[]): void {
    const standing = new Set<EntityId>();
    for (const entity of entities) {
      if (!(entity instanceof Prop)) {
        continue;
      }
      standing.add(entity.id);
      if (!this.props.has(entity.id)) {
        const desc = this.boxOf(boxOf(entity), entity.transform.heading, PROP_HEIGHT[entity.kind]);
        this.props.set(entity.id, { collider: this.fixed(desc), prop: entity });
      }
    }
    for (const [id, { collider, prop }] of this.props) {
      if (!standing.has(id)) {
        this.world.removeCollider(collider, false);
        this.props.delete(id);
        // Whoever lay against it falls on.
        const height = PROP_HEIGHT[prop.kind];
        for (const ragdoll of this.ragdolls) {
          if (
            ragdoll.asleep &&
            ragdoll.near(boxOf(prop), prop.transform.heading, height, LEANING)
          ) {
            ragdoll.wake();
          }
        }
      }
    }
  }

  /** A soldier fell: his corpse joins the world. */
  add(start: RagdollStart): Ragdoll {
    const ragdoll = new Ragdoll(this.rapier, this.world, start);
    this.ragdolls.push(ragdoll);
    return ragdoll;
  }

  /** His body is gone (faded): out of the world. */
  remove(corpse: Corpse): void {
    const ragdoll = this.ragdolls.find((other) => other === corpse);
    ragdoll?.remove();
    this.ragdolls = this.ragdolls.filter((other) => other !== corpse);
  }

  /** A new run: no corpses, no cover (the next run's props arrive with its first frame). */
  clear(): void {
    for (const ragdoll of this.ragdolls) {
      ragdoll.remove();
    }
    this.ragdolls = [];
    for (const { collider } of this.props.values()) {
      this.world.removeCollider(collider, false);
    }
    this.props.clear();
    this.owed = 0;
  }

  /** `seconds` of frame time: as many fixed steps as it holds, the rest owed to the next frame. */
  step(seconds: number): void {
    this.owed += seconds;
    let steps = Math.floor(this.owed / RAGDOLL_STEP);
    if (steps > MOST_STEPS) {
      this.owed -= (steps - MOST_STEPS) * RAGDOLL_STEP;
      steps = MOST_STEPS;
    }
    for (let i = 0; i < steps; i++) {
      this.stepOnce();
    }
    this.owed -= steps * RAGDOLL_STEP;
    if (steps > 0) {
      this.capAwake();
    }
  }

  private stepOnce(): void {
    const moving = this.ragdolls.filter((ragdoll) => !ragdoll.asleep);
    if (moving.length === 0) {
      return;
    }
    for (const ragdoll of moving) {
      ragdoll.beforeStep();
    }
    this.world.step();
    for (const ragdoll of moving) {
      ragdoll.afterStep();
    }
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

  private fixed(desc: Rapier3d.ColliderDesc): Rapier3d.Collider {
    return this.world.createCollider(
      desc.setFriction(SCENERY_FRICTION).setCollisionGroups(RAGDOLL_GROUPS.scenery),
    );
  }

  /** A box standing on the floor: `box` its footprint, `heading` its turn, `height` how tall. */
  private boxOf(box: BoxDef, heading: number, height: number): Rapier3d.ColliderDesc {
    const at = toBabylonPosition(box.center);
    const turn = Quaternion.RotationAxis(Vector3.Up(), toBabylonRotationY(heading));
    return this.rapier.ColliderDesc.cuboid(box.width / 2, height / 2, box.depth / 2)
      .setTranslation(at.x, height / 2, at.z)
      .setRotation(turn);
  }
}

/** A prop's footprint, where it stands now. */
function boxOf(prop: Prop): BoxDef {
  return { center: prop.transform.position, ...prop.size };
}
