import { Color3, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { lerpAngle } from '../../sim/core/angles';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import { kitOf } from '../../sim/defs/playerSoldier';
import type { SoldierKit } from '../../sim/vehicles/InfantryDef';
import type { Infantry } from '../../sim/vehicles/Infantry';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { HIT_FLASH, SOLDIER_FIRE } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import { burnStrength } from '../vfx/tankFire';
import type { EntityView, FrameTiming } from './EntityView';
import type { Death } from './infantry/deaths';
import type { BurningSoldier, FallenSoldiers } from './infantry/FallenSoldiers';
import { SoldierFigure } from './infantry/SoldierFigure';
import { buildHeldGun } from './infantry/soldierBody';
import { standingAt, stepSoldier, type SoldierPose } from './infantry/soldierMotion';
import { gunHeight, type MuzzlePose } from './muzzlePose';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';

/**
 * In first person his gun is drawn this much higher (u), up by his cheek, or
 * you'd never see it, and this far forward, so the stock isn't in your face.
 * A tube already on his shoulder goes down instead, or it would fill the view.
 */
const HELD: Readonly<Record<SoldierKit, { readonly lift: number; readonly forward: number }>> = {
  rifle: { lift: 0.11, forward: 0.03 },
  'machine-gun': { lift: 0.1, forward: 0.03 },
  rocket: { lift: -0.12, forward: 0.03 },
  flamer: { lift: 0.08, forward: 0.03 },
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
  private flashAge = Number.POSITIVE_INFINITY;

  constructor(
    private readonly scene: Scene,
    private readonly name: string,
    private readonly vehicle: Vehicle,
    private readonly infantry: Infantry,
    silhouette: SilhouetteStyle,
    private readonly fallen: FallenSoldiers,
  ) {
    const { faction, transform, turret } = vehicle;
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}-uniform`, scene);
    this.material.specularColor = Color3.Black();
    // You can change your gun (a refit rebuilds the view); a squad's soldiers keep theirs.
    const kit = kitOf(vehicle.mounts[0]?.weapon.def) ?? infantry.def.kit;
    this.kit = kit;
    this.figure = new SoldierFigure(scene, name, faction, kit, this.material, this.root);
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
      this.held = buildHeldGun(this.scene, this.vehicle.faction, this.kit);
      this.held.name = `${this.name}-held`;
      this.held.parent = this.root;
      this.held.material = this.material;
      this.held.isPickable = false;
      this.held.renderingGroupId = RENDER_GROUP.tanks;
      // Right by the camera, which stands inside its bounds.
      this.held.alwaysSelectAsActiveMesh = true;
    }
    this.held?.setEnabled(on);
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  setSilhouetteVisible(visible: boolean, inSmoke: number): void {
    this.silhouette?.setVisible(visible && !this.throughHisEyes, inSmoke);
  }

  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const { mounts, def } = this.vehicle;
    const mount = mounts.find((candidate) => candidate.hardpoint.id === hardpoint);
    return (
      mount && {
        height:
          gunHeight(def, mount.hardpoint, mount.weapon.def) +
          (this.throughHisEyes ? HELD[this.kit].lift : -this.figure.gunDrop),
        setback: 0,
        pitch: 0,
      }
    );
  }

  update(transform: Transform, frame: FrameTiming): void {
    const { turret } = this.vehicle;
    const facing = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    const { pinned } = this.infantry;
    this.pose = stepSoldier(this.pose, transform.position, facing, pinned, frame.seconds);
    this.figure.pose(this.pose);
    if (this.held !== undefined) {
      const { lift, forward } = HELD[this.kit];
      const ahead = Vec2.fromHeading(facing).scale(forward);
      this.held.position = toBabylonPosition(transform.position.add(ahead), lift);
      this.held.rotation.y = toBabylonRotationY(facing);
    }
    this.flashAge += frame.seconds;
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    const glow = this.vehicle.burning.active ? burnStrength(this.vehicle.burning.secondsLeft) : 0;
    const [r, g, b] = SOLDIER_FIRE.ember;
    this.material.emissiveColor.set(flash + glow * r, flash + glow * g, flash + glow * b);
  }

  /** One who was hit falls; one merely cleared away (a new run) just goes. */
  dispose(): void {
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
