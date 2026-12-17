import { Color3, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { lerpAngle } from '../../sim/core/angles';
import type { Transform } from '../../sim/core/Transform';
import type { Infantry } from '../../sim/vehicles/Infantry';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { HIT_FLASH } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import type { EntityView, FrameTiming } from './EntityView';
import type { Death } from './infantry/deaths';
import { SoldierFigure } from './infantry/SoldierFigure';
import { standingAt, stepSoldier, type SoldierPose } from './infantry/soldierMotion';
import { gunHeight, type MuzzlePose } from './muzzlePose';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';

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
  private flashAge = Number.POSITIVE_INFINITY;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    private readonly infantry: Infantry,
    silhouette: SilhouetteStyle,
  ) {
    const { faction, transform, turret } = vehicle;
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}-uniform`, scene);
    this.material.specularColor = Color3.Black();
    const { kit } = infantry.def;
    this.figure = new SoldierFigure(scene, name, faction, kit, this.material, this.root);
    this.pose = standingAt(transform.position, turret.heading);
    this.silhouette =
      silhouette === 'off' ? undefined : new TankSilhouette(scene, this.root, silhouette, faction);
  }

  /** What killed him, told before he leaves the world. */
  slain(death: Death): void {
    this.death = death;
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  setSilhouetteVisible(visible: boolean, inSmoke: number): void {
    this.silhouette?.setVisible(visible, inSmoke);
  }

  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const { mounts, def } = this.vehicle;
    const mount = mounts.find((candidate) => candidate.hardpoint.id === hardpoint);
    return (
      mount && {
        height: gunHeight(def, mount.hardpoint, mount.weapon.def) - this.figure.gunDrop,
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
    this.flashAge += frame.seconds;
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.material.emissiveColor.set(flash, flash, flash);
  }

  /** One who was hit falls; one merely cleared away (a new run) just goes. */
  dispose(): void {
    this.silhouette?.dispose();
    if (this.vehicle.health.depleted) {
      // Untold, he drops where he stands.
      const push = this.pose.heading + Math.PI;
      this.figure.fall(this.death ?? { cause: 'shot', push, seed: 1 });
    } else {
      this.figure.dispose();
    }
    this.root.dispose();
    this.material.dispose();
  }
}
