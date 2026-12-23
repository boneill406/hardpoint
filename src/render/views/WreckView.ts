import { Color3, DynamicTexture, Mesh, StandardMaterial, VertexBuffer } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Prop, WreckOf } from '../../sim/arena/Prop';
import { wrapAngle } from '../../sim/core/angles';
import type { Transform } from '../../sim/core/Transform';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { castShadow } from '../shadows';
import { HIT_FLASH, TANK_FIRE } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import type { BurningTank } from '../vfx/tankFire';
import { BurnGlow } from './BurnGlow';
import type { EntityView, FrameTiming } from './EntityView';
import { PrimitiveTankModel } from './tank/PrimitiveTankModel';
import {
  charred,
  WRECK_LOOK,
  wreckFire,
  wreckJitter,
  wreckSink,
  wreckSmoke,
  type WreckSmoke,
} from './wreck/wreckLook';

/** What a baked wreck keeps of each part's mesh: where it is, how it faces, its color. */
const KEPT: readonly string[] = [VertexBuffer.PositionKind, VertexBuffer.NormalKind];

/**
 * A wreck (wrecks plan W2): the vehicle it was, built by its own model, burnt
 * black (each part keeps a hint of its paint), sagging on its suspension with
 * its turret a little off and its guns drooping, burning a while and then
 * smoking (`wreckLook`). Nothing on it moves, so it is baked into one mesh,
 * one draw call, its parts' colors in the vertices. Drawn with the arena, so a
 * tank behind it shows its silhouette as behind a crate. Burnt out, it sinks
 * into the floor after its prop has gone (`sink`, kept by `RenderBridge`).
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

  constructor(
    scene: Scene,
    name: string,
    prop: Prop,
    readonly wreck: WreckOf,
  ) {
    this.placed = prop.transform;
    this.material = new StandardMaterial(`${name}-mat`, scene);
    this.material.specularColor = Color3.Black();
    this.mesh = bake(scene, name, wreck, prop.transform.heading);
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
    const strength = this.sinking > 0 ? 0 : wreckFire(this.age);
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
    const fire = this.sinking > 0 ? 0 : wreckFire(this.age);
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

/**
 * The vehicle's model, slumped, each part's color charred into its vertices,
 * merged into one mesh in the model's own frame; the model is then thrown away.
 */
function bake(scene: Scene, name: string, wreck: WreckOf, heading: number): Mesh {
  const model = new PrimitiveTankModel(scene, name, wreck.def, wreck.faction);
  slump(model, wreck, heading);
  const parts = model.root
    .getChildMeshes(false)
    .filter((part): part is Mesh => part instanceof Mesh && part.getTotalVertices() > 0);
  parts.forEach(paint);
  const merged = Mesh.MergeMeshes(parts, true, true);
  model.dispose();
  if (merged === null) {
    throw new Error(`Wreck ${name}: nothing to bake`);
  }
  merged.name = name;
  merged.parent = null;
  return merged;
}

/** Dead on its suspension: lower and leaning, the turret a little off where it pointed, guns down. */
function slump(model: PrimitiveTankModel, wreck: WreckOf, heading: number): void {
  const { hull, turret, guns } = model;
  const id = wreck.vehicle;
  hull.position.y -= WRECK_LOOK.settle;
  hull.rotation.z = WRECK_LOOK.lean * wreckJitter(id, 1);
  hull.rotation.x = WRECK_LOOK.lean * 0.5 * wreckJitter(id, 2);
  const slew = WRECK_LOOK.turretSlew * wreckJitter(id, 3);
  turret.rotation.y = toBabylonRotationY(wrapAngle(wreck.turret - heading + slew));
  for (const hardpoint of Object.keys(guns)) {
    model.poseGun(hardpoint, 0, -WRECK_LOOK.gunDroop);
  }
  model.root.computeWorldMatrix(true);
}

/** One part: its charred color in every vertex, and nothing kept but shape and normals. */
function paint(part: Mesh): void {
  const material = part.material;
  const own = material instanceof StandardMaterial ? material.diffuseColor : Color3.Gray();
  // The treads' scrolling pattern (a barrel's heat texture is not one): plain dark track.
  const tread =
    material instanceof StandardMaterial && material.diffuseTexture instanceof DynamicTexture;
  const dark = WRECK_LOOK.treads;
  const color = tread ? [dark, dark, dark, 1] : [...charred([own.r, own.g, own.b]), 1];
  for (const kind of part.getVerticesDataKinds()) {
    if (!KEPT.includes(kind)) {
      part.removeVerticesData(kind);
    }
  }
  const count = part.getTotalVertices();
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    colors.set(color, i * 4);
  }
  part.setVerticesData(VertexBuffer.ColorKind, colors);
}
