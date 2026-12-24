import { Color3, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Prop, WreckOf } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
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
import { WRECK_LOOK, wreckFire, wreckSink, wreckSmoke, type WreckSmoke } from './wreck/wreckLook';

/**
 * A wreck (wrecks plan W2, W3): the vehicle it was, built by its own model and
 * damaged as hard as it died (`bakeWreck`: knocked out, brewed up or blown
 * apart, from the killing hit): dented and buckled, burnt in patches, its
 * turret askew or thrown off, tracks slipped or thrown, a Humvee rolled over.
 * It burns a while, as long and as hard as its death says, and then smokes
 * (`wreckLook`). Nothing on it moves, so it is baked into one mesh, one draw
 * call, its parts' colors in the vertices. Drawn with the arena, so a tank
 * behind it shows its silhouette as behind a crate. Burnt out, it sinks into
 * the floor after its prop has gone (`sink`, kept by `RenderBridge`).
 */
export class WreckView implements EntityView {
  private readonly mesh: Mesh;
  private readonly material: StandardMaterial;
  private readonly glow = new BurnGlow();
  private age = 0;
  private flashAge = Number.POSITIVE_INFINITY;
  private sunk = 0;
  private sinking = 0;
  private placed: Transform;
  /** How hard it died: how it burns. */
  readonly degree: DeathDegree;

  /** `open`: where its turret may land if blown off (the arena and props as they stand). */
  constructor(
    scene: Scene,
    name: string,
    prop: Prop,
    readonly wreck: WreckOf,
    open?: OpenGround,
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
    const strength = this.sinking > 0 ? 0 : wreckFire(this.age, this.degree);
    if (strength <= 0) {
      return undefined;
    }
    const { position, heading } = this.placed;
    return { position, heading, ...this.hull, strength };
  }

  /** Its smoke now: none while it sinks. */
  smoke(): WreckSmoke {
    return this.sinking > 0 ? { perSecond: 0, heavy: false } : wreckSmoke(this.age);
  }

  /** A shot struck it (`BarricadeHit`): it flashes, as a tank does. */
  hitFlash(): void {
    this.flashAge = 0;
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.placed = transform;
    this.age += frame.seconds;
    this.mesh.position = toBabylonPosition(transform.position, -this.sunk);
    this.mesh.rotation.y = toBabylonRotationY(transform.heading);
    this.flashAge += frame.seconds;
    const flash =
      this.flashAge <= HIT_FLASH.duration
        ? HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration)
        : 0;
    const fire = this.sinking > 0 ? 0 : wreckFire(this.age, this.degree);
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
    this.mesh.dispose();
    this.material.dispose();
  }
}
