import { Color3, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { lerpAngle } from '../../sim/core/angles';
import { lerp } from '../../sim/core/scalar';
import type { Vec2 } from '../../sim/core/Vec2';
import type { Transform } from '../../sim/core/Transform';
import { HOLDS } from '../../sim/defs/infantry';
import { kitOf } from '../../sim/defs/playerSoldier';
import type { SoldierKit } from '../../sim/vehicles/InfantryDef';
import type { Infantry } from '../../sim/vehicles/Infantry';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { HIT_FLASH, SOLDIER_FIRE } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import { burnStrength } from '../vfx/tankFire';
import { fadeModel } from '../fog/fadeModel';
import type { EntityView, FrameTiming } from './EntityView';
import type { Death } from './infantry/deaths';
import type { BurningSoldier, FallenSoldiers } from './infantry/FallenSoldiers';
import { SoldierFigure } from './infantry/SoldierFigure';
import { buildModelGun } from './infantry/gunModels';
import { buildHeldGun, TUBE_BACK } from './infantry/soldierBody';
import { buildFirstPersonArms, soldierTexture, type SoldierModels } from './infantry/soldierModel';
import {
  shootsKneeling,
  standingAt,
  stepSoldier,
  type SoldierPose,
} from './infantry/soldierMotion';
import { pitchToward, stepPitch, tiltedMuzzle, type MuzzlePose } from './muzzlePose';
import { FLIGHT_HEIGHT } from './ProjectileView';
import { isMoldedLook, isToyLook } from '../toy/toyLook';
import { TOY_PALETTES } from '../toy/toyPalettes';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';

/**
 * In first person his gun is drawn this much higher (u) than he holds it
 * (`HOLDS`), up by his cheek, or you'd never see it. A tube already on his
 * shoulder goes down instead, or it would fill the view. Shots, flashes and
 * the aim line start at the muzzle as drawn here (`muzzlePose`).
 */
const HELD_LIFT: Readonly<Record<SoldierKit, number>> = {
  rifle: 0.11,
  sergeant: 0.11,
  'machine-gun': 0.1,
  rocket: -0.08,
  flamer: 0.08,
};

/**
 * A soldier on foot (infantry plan): walks, drops while pinned, and falls when
 * hit. Read-only, like every view.
 */
export class InfantryView implements EntityView {
  private readonly root: TransformNode;
  private readonly material: StandardMaterial;
  private readonly figure: SoldierFigure;
  private readonly silhouette: TankSilhouette | undefined;
  private pose: SoldierPose;
  private death: Death | undefined;
  private readonly kit: SoldierKit;
  /** His gun as he sees it, made when first looked through his eyes. */
  private held: Mesh | undefined;
  private throughHisEyes = false;
  /** How far up (rad) his gun points, seen through his eyes. */
  private heldPitch = 0;
  private flashAge = Number.POSITIVE_INFINITY;
  /** What his material gives off by itself: a toy's plastic a little (spike: toy mode). */
  private baseGlow = Color3.Black();

  constructor(
    private readonly scene: Scene,
    private readonly name: string,
    private readonly vehicle: Vehicle,
    private readonly infantry: Infantry,
    silhouette: SilhouetteStyle,
    private readonly fallen: FallenSoldiers,
    private readonly models?: SoldierModels,
    /** Whether a place is right beside cover lower than he stands. */
    private readonly besideLowCover: (point: Vec2) => boolean = () => false,
  ) {
    const { faction, transform, turret } = vehicle;
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}-uniform`, scene);
    this.material.specularColor = Color3.Black();
    // You can change your gun (a refit rebuilds the view); a squad's soldiers keep theirs.
    const kit = kitOf(vehicle.mounts[0]?.weapon.def) ?? infantry.def.kit;
    this.kit = kit;
    this.figure = new SoldierFigure(scene, name, faction, kit, this.material, this.root, models);
    if (isMoldedLook()) {
      // A classic army man: one molded plastic, his gun and kit cast with him.
      const plasticColor = TOY_PALETTES[faction].armor;
      this.material.diffuseColor = plasticColor;
      this.baseGlow = plasticColor.scale(0.04);
    } else if (this.figure.textured) {
      this.material.diffuseTexture = soldierTexture(scene, faction);
    }
    if (isToyLook()) {
      // Plastic, painted or not: a soft, wide shine.
      this.material.specularColor = new Color3(0.22, 0.22, 0.22);
      this.material.specularPower = 32;
    }
    this.pose = standingAt(transform.position, turret.heading);
    this.silhouette =
      silhouette === 'off' ? undefined : new TankSilhouette(scene, this.root, silhouette, faction);
  }

  /** What killed him, told before he leaves the world. */
  slain(death: Death): void {
    this.death = death;
  }

  /** Him on fire, for the flames on him; undefined if he isn't. */
  burning(): BurningSoldier | undefined {
    const { burning } = this.vehicle;
    return burning.active
      ? { points: this.figure.flamePoints(), strength: burnStrength(burning.secondsLeft) }
      : undefined;
  }

  /** In first person you see his hands and gun instead of him. */
  seeThrough(on: boolean): void {
    if (on === this.throughHisEyes) {
      return;
    }
    this.throughHisEyes = on;
    this.figure.root.setEnabled(!on);
    this.silhouette?.setVisible(false, 0);
    if (on && this.held === undefined) {
      const { faction } = this.vehicle;
      const { models } = this;
      const model =
        models === undefined
          ? undefined
          : buildModelGun(this.scene, models.guns, faction, this.kit);
      const arms =
        models === undefined
          ? undefined
          : buildFirstPersonArms(this.scene, models, faction, this.kit);
      this.held = buildHeldGun(this.scene, faction, this.kit, model, arms);
      this.held.name = `${this.name}-held`;
      this.held.parent = this.root;
      this.held.material = this.material;
      this.held.isPickable = false;
      this.held.renderingGroupId = RENDER_GROUP.tanks;
      // Right by the camera, which stands inside its bounds.
      this.held.alwaysSelectAsActiveMesh = true;
      // It tips about his gun's axis, not his feet.
      this.held.setPivotPoint(new Vector3(0, HOLDS[this.kit].height, 0));
    }
    this.held?.setEnabled(on);
  }

  /** Through his eyes: his gun where you see it, pointing where its shots will fly. */
  private aimHeld(transform: Transform, heading: number, seconds: number): void {
    const held = this.held;
    const mount = this.vehicle.mounts[0];
    if (held === undefined || mount === undefined) {
      return;
    }
    const { height } = HOLDS[this.kit];
    const lift = HELD_LIFT[this.kit];
    const { aimPoint } = this.vehicle.command;
    const flies = FLIGHT_HEIGHT[mount.weapon.def.projectile.look];
    const wanted =
      aimPoint === undefined
        ? 0
        : pitchToward(height + lift, flies, aimPoint.distanceTo(this.vehicle.turretPivot()));
    this.heldPitch = stepPitch(this.heldPitch, wanted, seconds);
    held.position = toBabylonPosition(transform.position, lift);
    held.rotation.y = toBabylonRotationY(heading);
    // Positive tips the muzzle down.
    held.rotation.x = -this.heldPitch;
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  setSilhouetteVisible(visible: boolean, inSmoke: number): void {
    this.silhouette?.setVisible(visible && !this.throughHisEyes, inSmoke);
  }

  /** His gun's muzzle as drawn: where he holds it, or through his eyes where you see it, tipped toward the aim. */
  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const mount = this.vehicle.mounts.find((candidate) => candidate.hardpoint.id === hardpoint);
    if (mount === undefined) {
      return undefined;
    }
    if (mount.hardpoint.trigger === 'utility') {
      // A grenade leaves his hand over his head, where its arc starts (P3).
      const thrown = mount.weapon.def.projectile.arc?.launchHeight ?? HOLDS[this.kit].height;
      return { height: thrown, setback: 0, pitch: 0 };
    }
    const { height, reach } = HOLDS[this.kit];
    const backblast = this.kit === 'rocket' ? reach + TUBE_BACK : undefined;
    const pose = this.throughHisEyes
      ? tiltedMuzzle(height + HELD_LIFT[this.kit], reach, this.heldPitch)
      : { height: height + this.figure.gunLift - this.figure.gunDrop, setback: 0, pitch: 0 };
    return backblast === undefined ? pose : { ...pose, backblast };
  }

  update(transform: Transform, frame: FrameTiming): void {
    const { turret, mounts } = this.vehicle;
    const facing = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    const { pinned } = this.infantry;
    // Behind a crate he keeps down: the sim has it hide him, and his head over it would say otherwise.
    const kneels = shootsKneeling(this.kit) || this.besideLowCover(transform.position);
    this.pose = stepSoldier(this.pose, transform.position, facing, pinned, kneels, frame.seconds);
    // His gun turns in a little, so its shots meet at what he aims at (P1).
    const mount = mounts[0];
    const swing = mount === undefined ? 0 : lerp(mount.previousSwing, mount.swing, frame.alpha);
    this.figure.pose(this.pose, swing);
    if (this.held !== undefined && this.throughHisEyes) {
      this.aimHeld(transform, facing + swing, frame.seconds);
    }
    this.flashAge += frame.seconds;
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    const glow = this.vehicle.burning.active ? burnStrength(this.vehicle.burning.secondsLeft) : 0;
    const [r, g, b] = SOLDIER_FIRE.ember;
    const base = this.baseGlow;
    this.material.emissiveColor.set(
      base.r + flash + glow * r,
      base.g + flash + glow * g,
      base.b + flash + glow * b,
    );
  }

  setShown(amount: number): void {
    fadeModel(this.root, amount);
  }

  /** One who was hit falls; one merely cleared away (a new run) just goes. */
  dispose(): void {
    this.setShown(1); // killed out of sight, his body is there to be found
    this.silhouette?.dispose();
    this.held?.dispose();
    this.figure.root.setEnabled(true);
    if (this.vehicle.health.depleted) {
      // Untold, he drops where he stands.
      const push = this.pose.heading + Math.PI;
      const death = this.death ?? { cause: 'shot', push, seed: 1 };
      // Burning already, burned to death, or carrying the fuel that just went up.
      const alight = this.vehicle.burning.active || death.cause === 'burned';
      if (alight || this.infantry.def.fuel !== undefined) {
        this.figure.catchFire();
      }
      this.figure.fall(death);
      this.fallen.add(this.figure);
    } else {
      this.figure.dispose();
    }
    this.root.dispose();
    this.material.dispose();
  }
}
