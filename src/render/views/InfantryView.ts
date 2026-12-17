import { Color3, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { lerpAngle } from '../../sim/core/angles';
import type { Transform } from '../../sim/core/Transform';
import type { Infantry } from '../../sim/vehicles/Infantry';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { HIT_FLASH } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import type { EntityView, FrameTiming } from './EntityView';
import { SoldierFigure } from './infantry/SoldierFigure';
import { soldierPlace, standingAt, stepSoldier, type SoldierPose } from './infantry/soldierMotion';
import { gunHeight, type MuzzlePose } from './muzzlePose';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';

interface Soldier {
  readonly figure: SoldierFigure;
  pose: SoldierPose;
}

/**
 * A squad on foot (infantry plan): one figure per soldier its health still
 * stands for. Each makes for their own place in the sim's formation, so the
 * squad strings out a little on the move and closes up to shoot. They drop
 * while pinned, and fall one at a time. Read-only, like every view.
 */
export class InfantryView implements EntityView {
  private readonly root: TransformNode;
  private readonly material: StandardMaterial;
  private readonly soldiers: Soldier[] = [];
  private readonly silhouette: TankSilhouette | undefined;
  private flashAge = Number.POSITIVE_INFINITY;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    private readonly infantry: Infantry,
    silhouette: SilhouetteStyle,
  ) {
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}-uniform`, scene);
    this.material.specularColor = Color3.Black();
    const { position } = vehicle.transform;
    infantry.def.soldiers.slice(0, infantry.standing).forEach((spot, i) => {
      const { faction } = vehicle;
      this.soldiers.push({
        figure: new SoldierFigure(scene, `${name}-${i}`, faction, this.material, this.root),
        pose: standingAt(
          soldierPlace(spot, position, vehicle.turret.heading),
          vehicle.turret.heading,
        ),
      });
    });
    this.silhouette =
      silhouette === 'off'
        ? undefined
        : new TankSilhouette(scene, this.root, silhouette, vehicle.faction);
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  setSilhouetteVisible(visible: boolean, inSmoke: number): void {
    this.silhouette?.setVisible(visible, inSmoke);
  }

  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const mount = this.vehicle.mounts.find((candidate) => candidate.hardpoint.id === hardpoint);
    return mount === undefined
      ? undefined
      : {
          height: gunHeight(this.vehicle.def, mount.hardpoint, mount.weapon.def),
          setback: 0,
          pitch: 0,
        };
  }

  update(transform: Transform, frame: FrameTiming): void {
    while (this.soldiers.length > Math.max(0, this.infantry.standing)) {
      this.soldiers.pop()?.figure.fall();
    }
    const { turret } = this.vehicle;
    const facing = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    this.soldiers.forEach((soldier, i) => {
      const spot = this.infantry.def.soldiers[i];
      if (spot !== undefined) {
        const place = soldierPlace(spot, transform.position, facing);
        soldier.pose = stepSoldier(
          soldier.pose,
          place,
          facing,
          this.infantry.pinned,
          frame.seconds,
        );
        soldier.figure.pose(soldier.pose);
      }
    });
    this.flashAge += frame.seconds;
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.material.emissiveColor.set(flash, flash, flash);
  }

  /** A squad wiped out falls; one merely cleared away (a new run) just goes. */
  dispose(): void {
    this.silhouette?.dispose();
    for (const { figure } of this.soldiers) {
      if (this.vehicle.health.depleted) {
        figure.fall();
      } else {
        figure.dispose();
      }
    }
    this.root.dispose();
    this.material.dispose();
  }
}
