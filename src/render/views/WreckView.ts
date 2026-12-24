import { Color3, Matrix, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Prop, WreckOf } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
import type { Vec2 } from '../../sim/core/Vec2';
import { WRECKS } from '../../sim/defs/wrecks';
import type { RagdollWorld } from '../ragdoll/RagdollWorld';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { castShadow } from '../shadows';
import { HIT_FLASH, TANK_FIRE } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import type { BurningTank } from '../vfx/tankFire';
import { BurnGlow } from './BurnGlow';
import type { EntityView, FrameTiming } from './EntityView';
import { bakeWreck } from './wreck/bakeWreck';
import type { DeathDegree } from './wreck/deathDegree';
import type { OpenGround } from './wreck/turretLanding';
import { chunksKnockedOff } from './wreck/wreckChunks';
import { WreckRig } from './wreck/WreckRig';
import { WRECK_LOOK, wreckFire, wreckSink, wreckSmoke, type WreckSmoke } from './wreck/wreckLook';

/**
 * A wreck (wrecks plan W2, W3): the vehicle it was, built by its own model and
 * damaged as hard as it died (`bakeWreck`: knocked out, brewed up or blown
 * apart, from the killing hit): dented and buckled, burnt in patches, its
 * turret askew or thrown off, tracks slipped or thrown, a Humvee rolled over.
 * It burns a while, as long and as hard as its death says, and then smokes
 * (`wreckLook`). It is baked into one mesh, one draw call, its parts' colors
 * in the vertices, on a skeleton (`WreckRig`, W3b): the hull hops on the
 * blast, and what it throws off flies there in the corpses' physics, from
 * where it was. Drawn with the arena, so a tank
 * behind it shows its silhouette as behind a crate. Burnt out, it sinks into
 * the floor after its prop has gone (`sink`, kept by `RenderBridge`).
 */
export class WreckView implements EntityView {
  private readonly mesh: Mesh;
  private readonly material: StandardMaterial;
  private readonly glow = new BurnGlow();
  private readonly rig: WreckRig;
  private age = 0;
  private flashAge = Number.POSITIVE_INFINITY;
  private sunk = 0;
  private sinking = 0;
  private placed: Transform;
  /** Health as of the last hit drawn: each quarter it loses knocks a chunk off (W7). */
  private health: number;
  /** Shot apart (W7): its pieces lie about; no fire, no smoke. */
  private shattered = false;
  /** How hard it died: how it burns. */
  readonly degree: DeathDegree;

  /**
   * `open`: where its turret may land if blown off (the arena and props as
   * they stand); `physics`: where its parts fly (none yet: they lie as laid).
   */
  constructor(
    scene: Scene,
    name: string,
    prop: Prop,
    readonly wreck: WreckOf,
    open?: OpenGround,
    physics?: RagdollWorld,
  ) {
    this.placed = prop.transform;
    this.material = new StandardMaterial(`${name}-mat`, scene);
    this.material.specularColor = Color3.Black();
    const baked = bakeWreck(scene, name, wreck, prop.transform, open);
    this.mesh = baked.mesh;
    this.degree = baked.damage.degree;
    this.mesh.material = this.material;
    this.mesh.renderingGroupId = RENDER_GROUP.arena;
    castShadow(this.mesh);
    const world = worldOf(prop.transform);
    const [x, z] = baked.away;
    const { width, length } = wreck.def.hull;
    // From its middle to its edge on the blast's side: what it tips about.
    const reach = Math.min(
      width / 2 / Math.max(Math.abs(x), 1e-3),
      length / 2 / Math.max(Math.abs(z), 1e-3),
    );
    this.rig = new WreckRig(
      scene,
      name,
      this.mesh,
      baked,
      this.degree,
      baked.away,
      reach,
      world,
      physics,
      prop.id,
      wreck.vehicle,
    );
    this.health = prop.health?.current ?? 0;
  }

  /** Its hull's size: for its fire and smoke. */
  get hull(): { readonly length: number; readonly width: number } {
    return this.wreck.def.hull;
  }

  /** Where it was last drawn. */
  get transform(): Transform {
    return this.placed;
  }

  /** Seconds since it was left. */
  get secondsOld(): number {
    return this.age;
  }

  /** Its fire now, for the tank fire effects; undefined once out (or sinking). */
  fire(): BurningTank | undefined {
    const strength = this.sinking > 0 || this.shattered ? 0 : wreckFire(this.age, this.degree);
    if (strength <= 0) {
      return undefined;
    }
    const { position, heading } = this.placed;
    return { position, heading, ...this.hull, strength };
  }

  /** Its smoke now: none while it sinks. */
  smoke(): WreckSmoke {
    return this.sinking > 0 || this.shattered
      ? { perSecond: 0, heavy: false }
      : wreckSmoke(this.age);
  }

  /** A shot struck it (`BarricadeHit`): it flashes, as a tank does. */
  hitFlash(): void {
    this.flashAge = 0;
  }

  /**
   * A shot struck it, leaving it `healthLeft` (W7): each quarter of its health
   * that goes knocks the chunk nearest the hit off (guns and running gear first).
   */
  struck(point: Vec2, healthLeft: number): void {
    const max = Math.max(1, Math.round(this.wreck.def.health * WRECKS.healthShare));
    const count = chunksKnockedOff(max, this.health, healthLeft);
    this.health = healthLeft;
    if (count > 0) {
      this.rig.knockOff(count, this.toMesh(point), false);
    }
  }

  /**
   * Shot apart (W7): everything still on it comes off, flung away from the
   * last hit. False with no physics to throw it in: then it just goes, as before.
   */
  shatter(point: Vec2): boolean {
    this.shattered = this.rig.knockOff(this.rig.chunksLeft, this.toMesh(point), true);
    return this.shattered;
  }

  /** A point on the floor in its mesh's frame, as it stands now. */
  private toMesh(point: Vec2): Vector3 {
    const at = toBabylonPosition(point);
    return Vector3.TransformCoordinates(at, worldOf(this.placed).invert());
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.placed = transform;
    this.age += frame.seconds;
    this.mesh.position = toBabylonPosition(transform.position, -this.sunk);
    this.mesh.rotation.y = toBabylonRotationY(transform.heading);
    this.rig.update(frame.seconds, worldOf(transform));
    this.flashAge += frame.seconds;
    const flash =
      this.flashAge <= HIT_FLASH.duration
        ? HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration)
        : 0;
    const fire = this.sinking > 0 || this.shattered ? 0 : wreckFire(this.age, this.degree);
    const ember = this.glow.update(fire * WRECK_LOOK.embers, frame.seconds);
    const [r, g, b] = TANK_FIRE.ember.color;
    this.material.emissiveColor.set(
      Math.min(1, flash + ember * r),
      Math.min(1, flash * 0.92 + ember * g),
      Math.min(1, flash * 0.8 + ember * b),
    );
  }

  /**
   * Burnt out (`WreckBurntOut`): one frame of sinking into the floor. True
   * while it is still going; then `RenderBridge` disposes it.
   */
  sink(seconds: number): boolean {
    this.sinking += seconds;
    this.sunk = wreckSink(this.sinking);
    this.update(this.placed, { seconds, alpha: 1 });
    return this.sinking < WRECK_LOOK.sink.seconds;
  }

  dispose(): void {
    this.rig.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}

/** Its mesh's pose in the world, before any sinking: where it stands now (a shove moves it, W6). */
function worldOf({ position, heading }: Transform): Matrix {
  const at = toBabylonPosition(position);
  return Matrix.RotationY(toBabylonRotationY(heading)).multiply(
    Matrix.Translation(at.x, at.y, at.z),
  );
}
